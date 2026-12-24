import { initWasm, openWorkbook } from "@betteroffice/xlsx";
import JSZip from "jszip";
import { beforeAll, expect, it } from "vite-plus/test";
import { prepareOffice } from "~/components/files/officeArchive";
import { readBook } from "./readBook";
import { AS_SAVED, resultsOnly } from "./savedResults";
import { writeBook, type Cells } from "./testBooks";
import { open } from "./testChanges";

// Whether a workbook shows the results it was saved with, after T3 has prepared it. Each input here
// has moved on since, so a result somebody calculated again reads differently.

beforeAll(() => initWasm());

const shown = async (bytes: ArrayBuffer) =>
  Object.fromEntries(
    open((await prepareOffice(bytes, "xlsx")).bytes).sheets.flatMap((sheet) =>
      sheet.cells.map((cell) => [
        `${String.fromCharCode(65 + cell.col)}${cell.row + 1}`,
        cell.error ? { error: cell.value } : cell.value,
      ]),
    ),
  );
const stale: Cells = { A1: 12, B1: { formula: "A1*2", saved: 20 } };

it("shows every kind of result as it was saved", async () => {
  const book = await writeBook({
    S: {
      ...stale,
      B2: { formula: 'IF(A1=10,"Yes","No")', saved: "Yes" },
      B3: { formula: "A1=10", saved: true },
      B4: { formula: "A1>10", saved: false },
      B5: { formula: "TODAY()", saved: 40000 },
    },
  });
  expect(await shown(book)).toEqual({
    ...{ A1: 12, B1: 20 },
    ...{ B2: "Yes", B3: true, B4: false, B5: 40000 },
  });
});

it.each([
  ["empty", ""],
  ["a space", " "],
  ["a space that does not break", "\u00a0"],
])("shows the rest as saved beside a result that is %s", async (_, blank) => {
  const book = await writeBook({
    S: { ...stale, C1: { formula: 'IF(A1<13,"",A1)', saved: blank } },
    Next: { D1: { formula: "S!C1", saved: blank }, E1: { formula: "S!A1&S!C1", saved: "10" } },
  });
  expect(await shown(book)).toEqual({ A1: 12, B1: 20, C1: blank, D1: blank, E1: "10" });
});

it("finds the shared text and the blank results each in its place", async () => {
  // Written out as Excel writes them: shared text, a formula that spans rows, an array and an error.
  const zip = await JSZip.loadAsync(await writeBook({ S: { A1: 0 } }));
  const sheet = "xl/worksheets/sheet1.xml";
  zip.file(
    "xl/sharedStrings.xml",
    `<?xml version="1.0"?>\r\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="2" uniqueCount="2"><si><t>Flow</t></si><si><t xml:space="preserve">Head </t></si></sst>`,
  );
  const cells = `<row r="1" spans="1:4"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>12</v></c><c r="C1"><f>B1*2</f><v>20</v></c><c r="D1" t="e"><f>1/(B1-10)</f><v>#DIV/0!</v></c></row><row r="2"><c r="A2" s="1" t="s"><v>1</v></c><c r="B2" s="1" t="str"><f t="shared" ref="B2:B3" si="0">IF(B1&gt;0,"",B1)</f><v></v></c><c r="C2" t="str"><f t="array" ref="C2:C3">IF(B1:B2&gt;"a","",B1:B2)</f><v/></c></row><row r="3"><c r="B3" t="str"><f t="shared" si="0"/><v></v></c><c r="C3" t="str"><v></v></c></row>`;
  const xml = await zip.file(sheet)!.async("string");
  zip.file(sheet, xml.replace(/<sheetData>.*<\/sheetData>/, `<sheetData>${cells}</sheetData>`));
  expect(await shown(await zip.generateAsync({ type: "arraybuffer" }))).toEqual({
    ...{ A1: "Flow", B1: 12, C1: 20, D1: { error: "#DIV/0!" } },
    ...{ A2: "Head ", B2: "", C2: "", B3: "", C3: "" },
  });
});

it("keeps every result, and no formula, for a workbook whose columns are resized", async () => {
  const book = await writeBook({
    S: {
      ...stale,
      C1: { formula: 'IF(A1<13,"",A1)', saved: "" },
      D1: { formula: 'A1&" m"', saved: "10 m" },
      E1: { formula: "A1=10", saved: true },
      F1: { formula: "A1:A1*2", array: "F1:F1", saved: 20 },
    },
  });
  const results = await resultsOnly((await prepareOffice(book, "xlsx")).bytes);
  const resized = openWorkbook(new Uint8Array(results!), AS_SAVED);
  resized.applyOps([{ type: "setColWidth", sheet: 0, col: 0, width: 40 }]);
  const { cells } = readBook(resized).sheets[0]!;
  expect(cells.map((cell) => cell.value)).toEqual([12, 20, "10 m", true, 20]);
  expect(cells.some((cell) => cell.formula !== null)).toBe(false);
});

it("calculates a workbook whose results were never saved, as a script leaves it", async () => {
  const book = await writeBook({ S: { ...stale, C1: { formula: "B1+1" } } });
  expect(await shown(book)).toEqual({ A1: 12, B1: 24, C1: 25 });
  expect(await resultsOnly((await prepareOffice(book, "xlsx")).bytes)).toBeNull();
});

it.each(["fullCalcOnLoad", "forceFullCalc"])(
  "calculates one that asks for it by %s",
  async (ask) => {
    const zip = await JSZip.loadAsync(await writeBook({ S: stale }));
    const xml = await zip.file("xl/workbook.xml")!.async("string");
    zip.file(
      "xl/workbook.xml",
      xml.replace("</sheets>", `</sheets><calcPr calcId="1" ${ask}="1"/>`),
    );
    const book = await zip.generateAsync({ type: "arraybuffer" });
    expect(await shown(book)).toEqual({ A1: 12, B1: 24 });
    expect(await resultsOnly((await prepareOffice(book, "xlsx")).bytes)).toBeNull();
  },
);
