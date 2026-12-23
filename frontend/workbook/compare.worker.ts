import { initWasm, openWorkbook } from "@betteroffice/xlsx";
import { prepareOffice } from "~/components/files/officeArchive";
import { serveWorker, type Method } from "~/components/files/office/worker-rpc";
import { compareWorkbooks, type WorkbookChanges } from "./compare";
import { readBook } from "./readBook";

type Version = { readonly bytes: ArrayBuffer; readonly prepared: boolean };
export type CompareMethods = {
  /** Null when T3 could read only part of the earlier version, which would hide what differs. */
  readonly compare: Method<
    { readonly before: Version; readonly after: Version },
    WorkbookChanges | null
  >;
};

async function open(version: Version) {
  const { bytes, truncated } = version.prepared
    ? { bytes: version.bytes, truncated: false }
    : await prepareOffice(version.bytes, "xlsx");
  return truncated ? null : readBook(openWorkbook(new Uint8Array(bytes)));
}

serveWorker<CompareMethods>({
  compare: async (input) => {
    await initWasm();
    const before = await open(input.before);
    const after = await open(input.after);
    return before && after ? compareWorkbooks(before, after) : null;
  },
});
