import { expect, it } from "vite-plus/test";
import JSZip from "jszip";
import { prepareOffice } from "~/components/files/officeArchive";
import { createWorkerClient } from "~/components/files/office/worker-rpc";
import type { SheetMethods } from "~/components/files/office/sheet-protocol";
import type { CompareMethods } from "./compare.worker";
import { writeBook } from "./testBooks";

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const path = "xl/worksheets/sheet1.xml";

async function manual(cell: string) {
  const zip = await JSZip.loadAsync(
    await writeBook({ S: { A1: 12, B1: { formula: "A1*2", saved: 20 } } }),
  );
  const sheet = await zip.file(path)!.async("string");
  zip.file(path, sheet.replace("</row>", cell + "</row>"));
  const book = await zip.file("xl/workbook.xml")!.async("string");
  zip.file(
    "xl/workbook.xml",
    book.replace("</sheets>", '</sheets><calcPr calcMode="manual" calcOnSave="0"/>'),
  );
  const { bytes, view, truncated } = await prepareOffice(
    await zip.generateAsync({ type: "arraybuffer" }),
    "xlsx",
  );
  expect(truncated).toBe(false);
  const engine = createWorkerClient<SheetMethods>(
    new Worker(new URL("../components/files/office/spreadsheet.worker.ts", import.meta.url), {
      type: "module",
    }),
  );
  await engine.call("open", { bytes, view: view! });
  return engine;
}

const cells = { sheet: 0, range: { top: 0, bottom: 0, left: 1, right: 2 } };

it.each([
  '<f>IF(A1&gt;10,"go","")</f><!--cache--><v/>',
  '<f>IF(A1&gt;10,"go","")</f><v><![CDATA[]]></v>',
  `<x:f xmlns:x="${NS}">IF(A1&gt;10,"go","")</x:f><v/>`,
  '<f>IF(A1&gt;10,"go","")</f><v/><extLst/>',
  `<f>IF(A1&gt;10,"go","")</f><x:v xmlns:x="${NS}"/>`,
  '<f>IF(A1&gt;10,"go","")</f><v xml:space="preserve"></v>',
])("shows the saved blank and leaves the other results alone with %s", async (xml) => {
  const engine = await manual(`<c r="C1" t="str">${xml}</c>`);
  try {
    expect(await engine.call("cells", cells)).toEqual([["20", ""]]);
  } finally {
    engine.close();
  }
});

it.each([
  "<f><![CDATA[A1+2]]></f><v>12</v>",
  "<f>A1+2</f><!--cache--><v>12</v>",
  "<f>A1+2</f><v><![CDATA[12]]></v>",
])("keeps the grid, clipboard and quote in agreement after a resize with %s", async (xml) => {
  const engine = await manual(`<c r="C1">${xml}</c>`);
  try {
    expect(await engine.call("cells", cells)).toEqual([["20", "12"]]);
    await engine.call("resize", { sheet: 0, axis: "row", index: 0, delta: 18 });
    const grid = await engine.call("cells", cells);
    const copy = await engine.call("copy", cells);
    const quote = (await engine.call("filled", cells))?.map(({ text }) => text);
    expect({ grid, copy, quote }).toEqual({
      grid: [["20", "12"]],
      copy: "20\t12",
      quote: ["20", "12"],
    });
  } finally {
    engine.close();
  }
});

it("calculates a script-written text formula with no result element", async () => {
  const zip = await JSZip.loadAsync(
    await writeBook({ S: { A1: 12, B1: { formula: 'A1&" units"' } } }),
  );
  const sheet = await zip.file(path)!.async("string");
  zip.file(path, sheet.replace('<c r="B1"', '<c r="B1" t="str"'));
  const { bytes, view } = await prepareOffice(
    await zip.generateAsync({ type: "arraybuffer" }),
    "xlsx",
  );
  const engine = createWorkerClient<SheetMethods>(
    new Worker(new URL("../components/files/office/spreadsheet.worker.ts", import.meta.url), {
      type: "module",
    }),
  );
  try {
    await engine.call("open", { bytes, view: view! });
    const selected = { sheet: 0, range: { top: 0, bottom: 0, left: 1, right: 1 } };
    expect(await engine.call("cells", selected)).toEqual([["12 units"]]);
  } finally {
    engine.close();
  }
});

async function dataTable(result: number) {
  const zip = await JSZip.loadAsync(
    await writeBook({
      S: {
        A1: 12,
        B1: { formula: "A1*2", saved: 20 },
        B3: { formula: "B1", saved: 20 },
        A4: 4,
        B4: result,
        A5: 5,
        B5: 10,
      },
    }),
  );
  const path = "xl/worksheets/sheet1.xml";
  const sheet = await zip.file(path)!.async("string");
  zip.file(path, sheet.replace('<c r="B4">', '<c r="B4"><f t="dataTable" ref="B4:B5" r1="A1"/>'));
  const book = await zip.file("xl/workbook.xml")!.async("string");
  zip.file(
    "xl/workbook.xml",
    book.replace("</sheets>", '</sheets><calcPr calcMode="manual" calcOnSave="0"/>'),
  );
  return prepareOffice(await zip.generateAsync({ type: "arraybuffer" }), "xlsx");
}

it("shows the first data table result as a value and lists a change as entered", async () => {
  const before = await dataTable(8);
  const after = await dataTable(9);
  const engine = createWorkerClient<SheetMethods>(
    new Worker(new URL("../components/files/office/spreadsheet.worker.ts", import.meta.url), {
      type: "module",
    }),
  );
  const comparison = createWorkerClient<CompareMethods>(
    new Worker(new URL("./compare.worker.ts", import.meta.url), { type: "module" }),
  );
  try {
    await engine.call("open", { bytes: after.bytes, view: after.view! });
    const input = await engine.call("input", { sheet: 0, cell: { row: 3, col: 1 } });
    const quote = await engine.call("filled", {
      sheet: 0,
      range: { top: 3, bottom: 3, left: 1, right: 1 },
    });
    const result = await comparison.call("compare", {
      before: { bytes: before.bytes, prepared: true },
      after: { bytes: after.bytes, prepared: true },
    });
    expect({ input, quote, changes: result?.changes.changes }).toMatchObject({
      input: "9",
      quote: [{ text: "9", formula: null }],
      changes: [{ kind: "entered", row: 3, col: 1, before: { text: "8" }, after: { text: "9" } }],
    });
  } finally {
    engine.close();
    comparison.close();
  }
});

// Excel writes the other cells of a volatile array formula with an empty formula:
// https://github.com/PSU3D0/formualizer/issues/568
async function volatileArray(formula: string, follower: string) {
  const zip = await JSZip.loadAsync(await writeBook({ S: { A1: 1, A2: 2, B1: 2, B2: 4 } }));
  const sheet = await zip.file(path)!.async("string");
  zip.file(
    path,
    sheet
      .replace('<c r="B1">', `<c r="B1"><f t="array" ref="B1:B2"${formula}</f>`)
      .replace('<c r="B2">', `<c r="B2">${follower}`),
  );
  return prepareOffice(await zip.generateAsync({ type: "arraybuffer" }), "xlsx");
}
const OFFSET = ' aca="1" ca="1">OFFSET(A1,0,0,2,1)*2';

it("shows no formula of its own in a cell a volatile array fills in", async () => {
  const { bytes, view } = await volatileArray(OFFSET, '<f ca="1"/>');
  const engine = createWorkerClient<SheetMethods>(
    new Worker(new URL("../components/files/office/spreadsheet.worker.ts", import.meta.url), {
      type: "module",
    }),
  );
  try {
    await engine.call("open", { bytes, view: view! });
    const input = await engine.call("input", { sheet: 0, cell: { row: 1, col: 1 } });
    const range = { top: 1, bottom: 1, left: 1, right: 1 };
    const quote = await engine.call("filled", { sheet: 0, range });
    // As it reads when the array is not volatile.
    expect({ input, quote }).toMatchObject({
      input: "4",
      quote: [{ text: "4", formula: "(array)" }],
    });
  } finally {
    engine.close();
  }
});

it("lists only the formula edited when an array stops being volatile", async () => {
  const before = await volatileArray(OFFSET, '<f ca="1"/>');
  const after = await volatileArray(">A1:A2*2", "");
  const comparison = createWorkerClient<CompareMethods>(
    new Worker(new URL("./compare.worker.ts", import.meta.url), { type: "module" }),
  );
  try {
    const result = await comparison.call("compare", {
      before: { bytes: before.bytes, prepared: true },
      after: { bytes: after.bytes, prepared: true },
    });
    expect(result?.changes.changes.map(({ row, col, kind }) => ({ row, col, kind }))).toEqual([
      { row: 0, col: 1, kind: "entered" },
    ]);
  } finally {
    comparison.close();
  }
});
