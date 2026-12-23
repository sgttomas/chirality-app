import { useEffect, useState } from "react";
import { createWorkerClient } from "~/components/files/office/worker-rpc";
import type { WorkbookChanges } from "./compare";
import type { CompareMethods } from "./compare.worker";
import type { WorkbookFile } from "./WorkbookFile";
import { baselineOf, rememberVersion, setBaseline, type Baseline } from "./versions";

export type Comparison =
  | { readonly state: "off" }
  | { readonly state: "working" | "failed"; readonly name: string }
  | { readonly state: "ready"; readonly name: string; readonly result: WorkbookChanges };

/** Compares the workbook on show with a version the person picked, and again each time it is saved. */
export function useComparison(file: WorkbookFile | null, bytes: ArrayBuffer) {
  const [earlier] = useState(() => (file ? rememberVersion(file.key, bytes) : []));
  const [baseline, choose] = useState<Baseline | null>(() => (file ? baselineOf(file.key) : null));
  const [done, setDone] = useState<{ baseline: Baseline; result: WorkbookChanges | null }>();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Own the comparison worker for this pair of versions and stop it on cleanup.
  useEffect(() => {
    if (!baseline) return;
    const controller = new AbortController();
    const engine = createWorkerClient<CompareMethods>(
      new Worker(new URL("./compare.worker.ts", import.meta.url), { type: "module" }),
    );
    void engine
      .call(
        "compare",
        {
          before: { bytes: baseline.bytes, prepared: baseline.prepared },
          after: { bytes, prepared: true },
        },
        { signal: controller.signal },
      )
      .then((result) => !controller.signal.aborted && setDone({ baseline, result }))
      .catch(() => !controller.signal.aborted && setDone({ baseline, result: null }))
      .finally(() => engine.close());
    return () => {
      controller.abort();
      engine.close();
    };
  }, [baseline, bytes]);
  const comparison: Comparison = !baseline
    ? { state: "off" }
    : done?.baseline !== baseline
      ? { state: "working", name: baseline.name }
      : done.result
        ? { state: "ready", name: baseline.name, result: done.result }
        : { state: "failed", name: baseline.name };
  return {
    earlier,
    comparison,
    compareWith: (next: Baseline | null) => {
      if (file) setBaseline(file.key, next);
      choose(next);
    },
  };
}
