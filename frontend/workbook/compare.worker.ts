import { initWasm, openWorkbook } from "@betteroffice/xlsx";
import { prepareOffice } from "~/components/files/officeArchive";
import { serveWorker, type Method } from "~/components/files/office/worker-rpc";
import { compareWorkbooks, type WorkbookChanges } from "./compare";
import { readBook } from "./readBook";

type Version = { readonly bytes: ArrayBuffer; readonly prepared: boolean };
export type CompareMethods = {
  readonly compare: Method<{ readonly before: Version; readonly after: Version }, WorkbookChanges>;
};

async function open(version: Version) {
  const bytes = version.prepared
    ? version.bytes
    : (await prepareOffice(version.bytes, "xlsx")).bytes;
  return readBook(openWorkbook(new Uint8Array(bytes)));
}

serveWorker<CompareMethods>({
  compare: async (input) => {
    await initWasm();
    return compareWorkbooks(await open(input.before), await open(input.after));
  },
});
