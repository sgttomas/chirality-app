import { useEffect, useState } from "react";
import { createWorkerClient } from "~/components/files/office/worker-rpc";
import type { WorkbookChanges } from "./compare";
import type { CompareMethods } from "./compare.worker";
import type { WorkbookFile } from "./WorkbookFile";
import { baselineOf, rememberVersion, setBaseline, type Baseline } from "./versions";

export type Comparison =
  | { readonly state: "off" }
  /** `partial`: T3 could read only some of the other workbook, so a difference could go unseen. */
  | { readonly state: "working" | "failed" | "partial"; readonly name: string }
  | { readonly state: "ready"; readonly name: string; readonly result: WorkbookChanges };

/**
 * Compares the workbook on show with a version the person picked, and again each time it is saved.
 * Does nothing with a workbook T3 shows only part of: what is missing would read as unchanged.
 */
export function useComparison(file: WorkbookFile | null, bytes: ArrayBuffer, partial: boolean) {
  const earlierThan = (shown: ArrayBuffer) =>
    file && !partial ? rememberVersion(file.key, shown) : [];
  const [seen, setSeen] = useState(() => ({ bytes, earlier: earlierThan(bytes) }));
  if (seen.bytes !== bytes) setSeen({ bytes, earlier: earlierThan(bytes) });
  const [baseline, choose] = useState<Baseline | null>(() => (file ? baselineOf(file.key) : null));
  const [done, setDone] = useState<{
    readonly baseline: Baseline;
    readonly bytes: ArrayBuffer;
    readonly comparison: Comparison;
  }>();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Own the comparison worker for this pair of versions and stop it on cleanup.
  useEffect(() => {
    if (!baseline || partial) return;
    const { name } = baseline;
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
          before: { bytes: baseline.bytes, prepared: baseline.prepared },
          after: { bytes, prepared: true },
        },
        { signal: controller.signal },
      )
      .then((result) =>
        finish(result ? { state: "ready", name, result } : { state: "partial", name }),
      )
      .catch(() => finish({ state: "failed", name }))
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
        : { state: "working", name: baseline.name };
  return {
    earlier: seen.earlier,
    comparison,
    compareWith: (next: Baseline | null) => {
      if (file) setBaseline(file.key, next);
      choose(next);
    },
  };
}
