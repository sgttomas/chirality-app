import JSZip from "jszip";
import { expect, it } from "vite-plus/test";
import { fingerprint, previousSave, savedAt } from "./versions";
import { writeBook } from "./testBooks";

const pack = async (cell: string, date: string) => {
  const zip = new JSZip();
  zip.file("xl/workbook.xml", "<workbook/>", { date: new Date(date) });
  zip.file("xl/worksheets/sheet1.xml", `<c>${cell}</c>`, { date: new Date(date) });
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
};
/** A workbook as T3 hands it over, unpacked. */
const save = async (flow: number, saved?: string) => {
  const zip = await JSZip.loadAsync(await writeBook({ S: { A1: flow } }, { saved }));
  return zip.generateAsync({ type: "arraybuffer", compression: "STORE" });
};

it("takes a repacked workbook for the same save, and a changed cell for a new one", async () => {
  const first = await pack("90", "2026-01-01T10:00:00Z");
  const again = await pack("90", "2026-01-01T11:30:00Z");
  const next = await pack("91", "2026-01-01T11:30:00Z");
  expect(new Uint8Array(first)).not.toEqual(new Uint8Array(again));
  expect(fingerprint(first)).toBe(fingerprint(again));
  expect(previousSave("book", first)).toBeNull();
  expect(previousSave("book", again)).toBeNull();
  expect(previousSave("book", next)?.bytes).toBe(first);
  expect(previousSave("book", next)?.bytes).toBe(first);
  expect(previousSave("another", next)).toBeNull();
});

it("names the previous save by the date in the file", async () => {
  const monday = await save(90, "2026-12-21T09:30:00Z");
  const tuesday = await save(155, "2026-12-22T16:05:00Z");
  expect(savedAt(tuesday)).toBe(Date.parse("2026-12-22T16:05:00Z"));
  previousSave("dated", monday);
  expect(previousSave("dated", tuesday)).toEqual({ bytes: monday, saved: savedAt(monday) });
  const wednesday = await save(300, "2026-12-23T08:00:00Z");
  expect(previousSave("dated", wednesday)).toEqual({ bytes: tuesday, saved: savedAt(tuesday) });
});

it("gives no date the file does not hold, nor one that both saves share", async () => {
  const [first, second] = [await save(90), await save(155)];
  previousSave("undated", first);
  expect(previousSave("undated", second)).toEqual({ bytes: first, saved: null });
  // A script can write a workbook without moving its date.
  const [before, after] = [
    await save(90, "2026-12-21T09:30:00Z"),
    await save(155, "2026-12-21T09:30:00Z"),
  ];
  previousSave("copied", before);
  expect(previousSave("copied", after)).toEqual({ bytes: before, saved: null });
  expect(savedAt(await save(90, "yesterday"))).toBeNull();
  expect(savedAt(new ArrayBuffer(64))).toBeNull();
});
