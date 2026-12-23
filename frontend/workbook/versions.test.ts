import JSZip from "jszip";
import { expect, it } from "vite-plus/test";
import { fingerprint, rememberVersion } from "./versions";

const pack = async (cell: string, date: string) => {
  const zip = new JSZip();
  zip.file("xl/workbook.xml", "<workbook/>", { date: new Date(date) });
  zip.file("xl/worksheets/sheet1.xml", `<c>${cell}</c>`, { date: new Date(date) });
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
};

it("takes a repacked workbook for the same version, and a changed cell for a new one", async () => {
  const first = await pack("90", "2026-01-01T10:00:00Z");
  const again = await pack("90", "2026-01-01T11:30:00Z");
  const saved = await pack("91", "2026-01-01T11:30:00Z");
  expect(new Uint8Array(first)).not.toEqual(new Uint8Array(again));
  expect(fingerprint(first)).toBe(fingerprint(again));
  expect(rememberVersion("book", first, 1)).toEqual([]);
  expect(rememberVersion("book", again, 2)).toEqual([]);
  expect(rememberVersion("book", saved, 3)).toEqual([{ at: 1, bytes: first }]);
  expect(rememberVersion("book", saved, 4)).toEqual([{ at: 1, bytes: first }]);
});

it("keeps the first version and the latest few", async () => {
  for (let index = 0; index < 12; index += 1)
    rememberVersion("many", await pack(String(index), "2026-01-01T10:00:00Z"), index);
  const kept = rememberVersion("many", await pack("11", "2026-01-01T10:00:00Z"), 99);
  expect(kept.map((version) => version.at)).toEqual([10, 9, 8, 7, 0]);
});

it("keeps the version before the last save of a workbook as large as T3 opens", async () => {
  // A small workbook in a large file: its parts first, and the end of its directory last.
  const large = async (mark: number) => {
    const zip = new Uint8Array(await pack(String(mark), "2026-01-01T10:00:00Z"));
    const bytes = new Uint8Array(50 * 1024 * 1024);
    bytes.set(zip.subarray(0, -22));
    bytes.set(zip.subarray(-22), bytes.length - 22);
    return bytes.buffer;
  };
  rememberVersion("large", await large(1), 1);
  for (const at of [2, 3, 4]) {
    const kept = rememberVersion("large", await large(at), at);
    expect(kept.map((version) => version.at)).toEqual([at - 1]);
  }
});
