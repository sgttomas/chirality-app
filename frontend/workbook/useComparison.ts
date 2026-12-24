import { useEffect, useState } from "react";
import { createWorkerClient } from "~/components/files/office/worker-rpc";
import type { WorkbookChanges } from "./compare";
import type { CompareMethods } from "./compare.worker";
import type { WorkbookFile } from "./WorkbookFile";
import { baselineOf, previousSave, setBaseline, type Baseline } from "./versions";

export type Comparison =
  | { readonly state: "off" }
  /** `partial`: T3 could read only some of the other workbook, so a difference could go unseen. */
  | (Pick<Baseline, "name" | "saved"> &
      (
        | { readonly state: "working" | "failed" | "partial" }
        | { readonly state: "ready"; readonly result: WorkbookChanges }
      ));

/**
 * Compares the workbook on show with a version the person picked, and again each time it is saved.
 * Does nothing with a workbook T3 shows only part of: what is missing would read as unchanged.
 */
export function useComparison(file: WorkbookFile | null, bytes: ArrayBuffer, partial: boolean) {
  const before = (shown: ArrayBuffer) => (file && !partial ? previousSave(file.key, shown) : null);
  const [seen, setSeen] = useState(() => ({ bytes, previous: before(bytes) }));
  if (seen.bytes !== bytes) setSeen({ bytes, previous: before(bytes) });
  const [baseline, choose] = useState<Baseline | null>(() => (file ? baselineOf(file.key) : null));
  const [done, setDone] = useState<{
    readonly baseline: Baseline;
    readonly bytes: ArrayBuffer;
    readonly comparison: Comparison;
  }>();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Own the comparison worker for this pair of versions and stop it on cleanup.
  useEffect(() => {
    if (!baseline || partial) return;
    const { name, prepared, saved } = baseline;
    const controller = new AbortController();
    const engine = createWorkerClient<CompareMethods>(
      new Worker(new URL("./compare.worker.ts", import.meta.url), { type: "module" }),
    );
    const finish = (comparison: Comparison) => {
      if (!controller.signal.aborted) setDone({ baseline, bytes, comparison });
    };
    void engine
      .call(
        "compare",
        {
          before: { bytes: baseline.bytes, prepared },
          after: { bytes, prepared: true },
        },
        { signal: controller.signal },
      )
      .then((result) =>
        finish(
          result
            ? {
                state: "ready",
                name,
                saved: prepared ? saved : result.saved,
                result: result.changes,
              }
            : { state: "partial", name, saved },
        ),
      )
      .catch(() => finish({ state: "failed", name, saved }))
      .finally(() => engine.close());
    return () => {
      controller.abort();
      engine.close();
    };
  }, [baseline, bytes, partial]);
  const comparison: Comparison =
    !baseline || partial
      ? { state: "off" }
      : done?.baseline === baseline && done.bytes === bytes
        ? done.comparison
        : { state: "working", name: baseline.name, saved: baseline.saved };
  return {
    previous: seen.previous,
    comparison,
    compareWith: (next: Baseline | null) => {
      if (file) setBaseline(file.key, next);
      choose(next);
    },
  };
}
