import { initWasm, openWorkbook } from "@betteroffice/xlsx";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { changeAddress, compareWorkbooks, type BookSheet } from "./compare";
import { readBook } from "./readBook";
import { followReferences } from "./references";
import { pumpStation, type Edit } from "./testBooks";

const read = async (edit: Edit) => readBook(openWorkbook(new Uint8Array(await pumpStation(edit))));
const compare = async (before: Edit, after: Edit) =>
  compareWorkbooks(await read(before), await read(after));
const side = (cell: { readonly formula: string | null; readonly text: string } | null) =>
  cell === null ? "nothing" : `${cell.formula ? `=${cell.formula} ` : ""}${cell.text}`;
const rows = async (before: Edit, after: Edit) =>
  (await compare(before, after)).changes.map(
    (change) =>
      `${change.kind} ${change.sheet}!${changeAddress(change)} ${side(change.before)} > ${side(change.after)}`,
  );

beforeAll(() => initWasm());

describe("two versions of a workbook", () => {
  it("finds nothing between identical versions", async () => {
    expect(await rows({}, {})).toEqual([]);
  });
  it("separates what was entered from what followed", async () => {
    expect(await rows({}, { flow: 155 })).toMatchInlineSnapshot(`
      [
        "entered Basis!B4 90 > 155",
        "calculated Basis!B9 =ROUNDUP(B4/B5,0) 2 > =ROUNDUP(B4/B5,0) 4",
        "calculated Basis!B10 =SUM(Loads!F4:F8) 30.5 > =SUM(Loads!F4:F8) 54.5",
        "calculated Loads!E4 =Basis!$B$9 2 > =Basis!$B$9 4",
        "calculated Loads!F4 =C4*D4*E4 24.0 > =C4*D4*E4 48.0",
        "calculated Loads!F10 =SUM(F4:F8) 30.5 > =SUM(F4:F8) 54.5",
      ]
    `);
  });
  it("shows a changed input whose results did not move", async () => {
    expect(await rows({}, { flow: 95 })).toEqual(["entered Basis!B4 90 > 95"]);
  });
  it("shows a formula typed over with the number it already gave", async () => {
    expect(await rows({}, { typedOver: true })).toEqual(["entered Loads!F6 =C6*D6*E6 4.4 > 4.4"]);
  });
  it("shows a changed formula and its results", async () => {
    expect(await rows({}, { allowance: true })).toMatchInlineSnapshot(`
      [
        "calculated Basis!B10 =SUM(Loads!F4:F8) 30.5 > =SUM(Loads!F4:F8) 30.6",
        "entered Loads!F7 =C7*D7*E7 0.9 > =C7*D7*E7*1.1 1.0",
        "calculated Loads!F10 =SUM(F4:F8) 30.5 > =SUM(F4:F8) 30.6",
      ]
    `);
  });
  it("reads an inserted row as one change, not a sheet of them", async () => {
    expect(await rows({}, { addedRow: true })).toMatchInlineSnapshot(`
      [
        "calculated Basis!B10 =SUM(Loads!F4:F8) 30.5 > =SUM(Loads!F4:F9) 33.0",
        "row-added Loads!A7 nothing > L06, Trace heating, 2.5, 1, 1, 2.5",
        "calculated Loads!F11 =SUM(F4:F8) 30.5 > =SUM(F4:F9) 33.0",
      ]
    `);
  });
  it("reads a removed row the same way", async () => {
    expect(await rows({ addedRow: true }, {})).toMatchInlineSnapshot(`
      [
        "calculated Basis!B10 =SUM(Loads!F4:F9) 33.0 > =SUM(Loads!F4:F8) 30.5",
        "row-removed Loads!A7 L06, Trace heating, 2.5, 1, 1, 2.5 > nothing",
        "calculated Loads!F10 =SUM(F4:F9) 33.0 > =SUM(F4:F8) 30.5",
      ]
    `);
  });
  it("reads an inserted column as one change", async () => {
    expect(await rows({}, { addedColumn: true })).toMatchInlineSnapshot(`
      [
        "column-added Loads!E1 nothing > Phases, 3, 3, 3, 3, 3",
      ]
    `);
  });
  it("follows a renamed sheet", async () => {
    const result = await compare({}, { loadsName: "Load list" });
    expect(result.changes).toEqual([]);
    expect(result.sheetsRenamed).toEqual([{ before: "Loads", after: "Load list" }]);
  });
  it("goes by the viewer's own calculation, so a stale saved result does not show", async () => {
    expect(await rows({}, { staleResult: true })).toEqual([]);
  });
  it("leaves formatting alone", async () => {
    expect(await rows({}, { moreDecimals: true })).toEqual([]);
  });
});

describe("followReferences", () => {
  const still = (index: number) => index;
  const inserted = {
    name: "Stations",
    row: (row: number) => (row >= 8 ? row + 1 : row),
    col: still,
  };
  const removed = {
    name: "My data",
    row: (row: number) => (row === 4 ? undefined : row > 4 ? row - 1 : row),
    col: still,
  };
  const home = { name: "Plan", row: still, col: still };
  const sheets = new Map([
    ["stations", inserted],
    ["my data", removed],
    ["plan", home],
  ]);
  it.each([
    ["SUM(Stations!H6:H11)", "SUM(Stations!H6:H12)"],
    ["Stations!$H$9*2+H9", "Stations!$H$10*2+H9"],
    ["'My data'!A5", "'My data'!#REF!"],
    ["SUM('My data'!A2:A5)", "SUM('My data'!A2:A4)"],
    ["SUM(Stations!9:9)", "SUM(Stations!10:10)"],
    ["SUM(Stations!H:H)", "SUM(Stations!H:H)"],
    ['IF(A1="Stations!H9",LOG10(A2),Table1[H9])', 'IF(A1="Stations!H9",LOG10(A2),Table1[H9])'],
    ["Other!H9+[1]Stations!H9", "Other!H9+[1]Stations!H9"],
  ])("%s", (formula, expected) => {
    expect(followReferences(formula, home, sheets)).toBe(expected);
  });
});

it("compares a sheet of 60,000 cells with rows inserted throughout without slowing to a crawl", () => {
  const sheet = (rows: number[]): BookSheet[] => [
    {
      id: "1",
      name: "Data",
      cells: rows.flatMap((id, row) =>
        Array.from({ length: 12 }, (_, col) => ({
          row,
          col,
          text: `${id}-${col}`,
          value: `${id}-${col}`,
          formula: null,
        })),
      ),
    },
  ];
  const before = Array.from({ length: 5000 }, (_, index) => index);
  const after = before.flatMap((id) => (id % 500 === 7 ? [id, id + 0.5] : [id]));
  const started = performance.now();
  const result = compareWorkbooks(sheet(before), sheet(after));
  expect(result.changes.map((change) => change.kind)).toEqual(Array(10).fill("row-added"));
  expect(performance.now() - started).toBeLessThan(10_000);
});
