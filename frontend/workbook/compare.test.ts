import { initWasm, openWorkbook } from "@betteroffice/xlsx";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { changeAddress, compareWorkbooks, type Book } from "./compare";
import { readBook } from "./readBook";
import { formulaShape } from "./references";
import { pumpStation, writeBook, type Cells, type Edit } from "./testBooks";

const open = (bytes: ArrayBuffer) => readBook(openWorkbook(new Uint8Array(bytes)));
const compare = async (before: Edit, after: Edit) =>
  compareWorkbooks(open(await pumpStation(before)), open(await pumpStation(after)));
const side = (cell: { readonly formula: string | null; readonly text: string } | null) =>
  cell === null ? "nothing" : `${cell.formula ? `${cell.formula} ` : ""}${cell.text}`;
const list = (result: ReturnType<typeof compareWorkbooks>) =>
  result.changes.map(
    (change) =>
      `${change.kind} ${change.sheet}!${changeAddress(change)} ${side(change.before)} > ${side(change.after)}`,
  );
const rows = async (before: Edit, after: Edit) => list(await compare(before, after));

type Sheets = Readonly<Record<string, Cells>>;
type Names = Readonly<Record<string, string>>;
const books = async (before: Sheets, after: Sheets, names: readonly [Names, Names] = [{}, {}]) =>
  compareWorkbooks(
    open(await writeBook(before, { names: names[0] })),
    open(await writeBook(after, { names: names[1] })),
  );
const f = (formula: string, array?: string) => (array ? { formula, array } : { formula });
/** `B3` down, one value a row, each beside its name. */
const column = (values: readonly number[], from = 3): Cells =>
  Object.fromEntries(
    values.flatMap((value, at) => [
      [`A${from + at}`, `Item ${value}`],
      [`B${from + at}`, value],
    ]),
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

describe("a formula nobody edited", () => {
  const items = [10, 20, 30, 40];
  it.each(["Q1", "FY25", "P1", "R1C1", "TRUE", "Rev.A", "Load list", "O'Neil", "2024"])(
    "is unchanged when it names sheet %s",
    async (name) => {
      const quoted = `'${name.replaceAll("'", "''")}'!`;
      const book = { [name]: column(items), Sum: { B1: f(`SUM(${quoted}B3:B6)`) } };
      expect(list(await books(book, book))).toEqual([]);
    },
  );
  it("is unchanged when a row is written under a range that runs past the data", async () => {
    const total = { B1: f("SUM(B3:B100)") };
    const book = (values: number[]) => ({ S: { ...total, ...column(values) } });
    expect(list(await books(book(items), book([...items, 5])))).toEqual([
      "calculated S!B1 =SUM(B3:B100) 100 > =SUM(B3:B100) 105",
      "row-added S!A7 nothing > Item 5, 5",
    ]);
    const noted = { S: { ...total, ...column(items), A9: "Checked" } };
    expect(list(await books(book(items), noted))).toEqual(["row-added S!A9 nothing > Checked"]);
  });
  it("is unchanged when a range covers the whole height of a sheet", async () => {
    const total = { T: { A1: f("SUM(S!B1:B1048576)"), A2: f("SUM(S!B:B)") } };
    const book = (values: number[]) => ({ S: column(values), ...total });
    expect(list(await books(book(items), book([10, 5, 20, 30, 40])))).toEqual([
      "row-added S!A4 nothing > Item 5, 5",
      "calculated T!A1 =SUM(S!B1:B1048576) 100 > =SUM(S!B1:B1048576) 105",
      "calculated T!A2 =SUM(S!B:B) 100 > =SUM(S!B:B) 105",
    ]);
  });
  it("is unchanged when a copy of the last row is inserted into its range", async () => {
    const book = (values: number[]) => ({
      S: { ...column(values, 1), [`B${values.length + 6}`]: f(`SUM(B1:B${values.length})`) },
    });
    expect(list(await books(book([10, 20, 30]), book([10, 20, 30, 30])))).toEqual([
      "row-added S!A4 nothing > Item 30, 30",
      "calculated S!B10 =SUM(B1:B3) 60 > =SUM(B1:B4) 90",
    ]);
  });
  it("is unchanged when the row it pointed to was deleted", async () => {
    const before = { S: { ...column([10, 20, 30, 40]), D1: f("B4*2"), D2: f("SUM(B3:B6)") } };
    const after = { S: { ...column([10, 30, 40]), D1: f("#REF!*2"), D2: f("SUM(B3:B5)") } };
    expect(list(await books(before, after))).toEqual([
      "calculated S!D1 =B4*2 40 > =#REF!*2 #REF!",
      "calculated S!D2 =SUM(B3:B6) 100 > =SUM(B3:B5) 80",
      "row-removed S!A4 Item 20, 20 > nothing",
    ]);
  });
});

describe("a formula somebody edited", () => {
  const items = column([10, 20, 30, 40]);
  const entered = async (before: string, after: string, extra: Cells = {}) => {
    const changes = list(
      await books({ S: { ...items, D1: f(before) } }, { S: { ...items, ...extra, D1: f(after) } }),
    );
    return changes.filter((change) => change.startsWith("entered"));
  };
  it.each([
    ["another cell", "B3*2", "B4*2"],
    ["a shorter range", "SUM(B3:B6)", "SUM(B3:B5)"],
    ["a longer open range", "SUM(B3:B100)", "SUM(B3:B200)"],
    ["a fixed reference", "B3*2", "$B$3*2"],
    ["spaces inside words", 'IF(A3="a  b",1,2)', 'IF(A3="a b",1,2)'],
  ])("is entered: %s", async (_, before, after) => {
    expect(await entered(before, after)).toHaveLength(1);
  });
  it("is entered when a range is stretched over a copy written below it", async () => {
    const book = (values: number[]) => ({
      S: { ...column(values, 1), B9: f(`SUM(B1:B${values.length})`) },
    });
    expect(list(await books(book([10, 20, 30]), book([10, 20, 30, 30])))).toContain(
      "entered S!B9 =SUM(B1:B3) 60 > =SUM(B1:B4) 90",
    );
  });
  it("is entered even beside a new row", async () => {
    expect(await entered("SUM(B3:B6)", "SUM(B4:B6)", { A7: "New", B7: 1 })).toHaveLength(1);
    expect(await entered("SUM(B3:B100)", "SUM(B3:B200)", { A7: "New", B7: 1 })).toHaveLength(1);
  });
});

describe("array formulas", () => {
  const book = (last: number, formula: ReturnType<typeof f>): Sheets => ({
    S: { A1: 1, A2: 2, A3: last, C1: formula },
  });
  it("recalculate every cell they fill", async () => {
    const doubled = f("A1:A3*2", "C1:C3");
    expect(list(await books(book(3, doubled), book(7, doubled)))).toEqual([
      "entered S!A3 3 > 7",
      "calculated S!C3 6 > 14",
    ]);
  });
  it("differ from the same formula without the array", async () => {
    const [array, simple] = [f("SUM(A1:A3*2)", "C1"), f("SUM(A1:A3*2)")];
    expect(list(await books(book(3, array), book(3, simple)))).toEqual([
      "entered S!C1 {=SUM(A1:A3*2)} 12 > =SUM(A1:A3*2) 12",
    ]);
  });
});

it("compares entries to the last digit a workbook keeps", async () => {
  const book = (a: number, b: number) => ({ S: { A1: a, A2: b } });
  const before = book(123456789012341, 1.00000000000001);
  expect(list(await books(before, book(123456789012342, 1.00000000000002)))).toEqual([
    "entered S!A1 123456789012341 > 123456789012342",
    "entered S!A2 1.00000000000001 > 1.00000000000002",
  ]);
});

it("tells a number from the same digits as text", async () => {
  expect(list(await books({ S: { A1: 5 } }, { S: { A1: "5" } }))).toEqual(['entered S!A1 5 > "5"']);
});

it("reads across long blank stretches", async () => {
  const book = (value: number) => ({ S: { A1: value, Z200000: "far" } });
  expect(list(await books(book(1), book(1)))).toEqual([]);
  expect(list(await books(book(1), book(2)))).toEqual(["entered S!A1 1 > 2"]);
});

it("matches columns by their headings when every number is revised", async () => {
  const table = (by: number): Cells =>
    Object.fromEntries(
      Array.from({ length: 30 }, (_, row) => row).flatMap((row) =>
        ["A", "B", "C"].map((col, at) => [
          `${col}${row + 1}`,
          row === 0 ? `Heading ${col}` : ((row * 7919 * (at + 3)) % 9973) + by / 8,
        ]),
      ),
    );
  const kinds = (await books({ S: table(1) }, { S: table(2) })).changes.map(({ kind }) => kind);
  expect(new Set(kinds)).toEqual(new Set(["entered"]));
});

it("lists names that point elsewhere, came or went", async () => {
  const sheet = { S: { B1: 1.5, B2: 1.5, C3: f("10*Rate") } };
  const result = await books(sheet, sheet, [
    { Rate: "S!$B$1", Factor: "3" },
    { Rate: "S!$B$2", Margin: "0.1" },
  ]);
  expect(result.changes).toEqual([]);
  expect(result.names).toEqual([
    { name: "Rate", before: "S!$B$1", after: "S!$B$2" },
    { name: "Factor", before: "3", after: null },
    { name: "Margin", before: null, after: "0.1" },
  ]);
});

it("blanks cell references and nothing that only looks like one", () => {
  expect(formulaShape('IF(A1="Stations!H9",LOG10(A2),Table1[H9])+[1]S!H9+Q1!$B$2')).toBe(
    'IF(@="Stations!H9",LOG10(@),Table1[H9])+[1]S!H9+@',
  );
});

it("compares a sheet of 60,000 cells with rows inserted throughout without slowing to a crawl", () => {
  const sheet = (rows: number[]): Book => ({
    names: [],
    sheets: [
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
    ],
  });
  const before = Array.from({ length: 5000 }, (_, index) => index);
  const after = before.flatMap((id) => (id % 500 === 7 ? [id, id + 0.5] : [id]));
  const started = performance.now();
  const result = compareWorkbooks(sheet(before), sheet(after));
  expect(result.changes.map((change) => change.kind)).toEqual(Array(10).fill("row-added"));
  expect(performance.now() - started).toBeLessThan(10_000);
});
