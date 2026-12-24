import { initWasm, openWorkbook } from "@betteroffice/xlsx";
import { prepareOffice } from "~/components/files/officeArchive";
import { serveWorker, type Method } from "~/components/files/office/worker-rpc";
import { compareWorkbooks, type WorkbookChanges } from "./compare";
import { readBook } from "./readBook";
import { AS_SAVED } from "./savedResults";
import { savedAt } from "./versions";

type Version = { readonly bytes: ArrayBuffer; readonly prepared: boolean };
export type CompareMethods = {
  /** The changes, and when the earlier version was saved. Null when T3 could read only part of it. */
  readonly compare: Method<
    { readonly before: Version; readonly after: Version },
    { readonly changes: WorkbookChanges; readonly saved: number | null } | null
  >;
};

async function open(version: Version) {
  const { bytes, truncated } = version.prepared
    ? { bytes: version.bytes, truncated: false }
    : await prepareOffice(version.bytes, "xlsx");
  if (truncated) return null;
  return { book: readBook(openWorkbook(new Uint8Array(bytes), AS_SAVED)), saved: savedAt(bytes) };
}

serveWorker<CompareMethods>({
  compare: async (input) => {
    await initWasm();
    const before = await open(input.before);
    const after = await open(input.after);
    return before && after
      ? { changes: compareWorkbooks(before.book, after.book), saved: before.saved }
      : null;
  },
});
