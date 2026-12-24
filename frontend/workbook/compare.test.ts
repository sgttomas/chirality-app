import { initWasm } from "@betteroffice/xlsx";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { compareWorkbooks, type Book } from "./compare";
import { formulaShape } from "./references";
import { pumpStation, type Cells, type Edit } from "./testBooks";
import { books, column, f, list, open } from "./testChanges";

const compare = async (before: Edit, after: Edit) =>
  compareWorkbooks(open(await pumpStation(before)), open(await pumpStation(after)));
const rows = async (before: Edit, after: Edit) => list(await compare(before, after));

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
        "moved Basis!B10 =SUM(Loads!F4:F8) 30.5 > =SUM(Loads!G4:G8) 30.5",
        "column-added Loads!E1 nothing > Phases, 3, 3, 3, 3, 3",
        "moved Loads!G4 =C4*D4*E4 24.0 > =C4*D4*F4 24.0",
        "moved Loads!G5 =C5*D5*E5 0.0 > =C5*D5*F5 0.0",
        "moved Loads!G6 =C6*D6*E6 4.4 > =C6*D6*F6 4.4",
        "moved Loads!G7 =C7*D7*E7 0.9 > =C7*D7*F7 0.9",
        "moved Loads!G8 =C8*D8*E8 1.2 > =C8*D8*F8 1.2",
      ]
    `);
  });
  it("follows a renamed sheet", async () => {
    const result = await compare({}, { loadsName: "Load list" });
    expect(list(result)).toEqual([
      "moved Basis!B10 =SUM(Loads!F4:F8) 30.5 > =SUM('Load list'!F4:F8) 30.5",
    ]);
    expect(result.sheetsRenamed).toEqual([{ before: "Loads", after: "Load list" }]);
  });
  it("goes by the results each was saved with", async () => {
    const saved = (flow: number, pumps: number) => ({
      Basis: {
        A4: "Peak flow",
        B4: flow,
        A9: "Duty pumps",
        B9: { ...f("ROUNDUP(B4/50,0)"), saved: pumps },
      },
    });
    // Saved under manual calculation, so its result does not follow from its input yet.
    expect(list(await books(saved(90, 2), saved(155, 2)))).toEqual(["entered Basis!B4 90 > 155"]);
    expect(list(await books(saved(155, 2), saved(155, 4)))).toEqual([
      "calculated Basis!B9 =ROUNDUP(B4/50,0) 2 > =ROUNDUP(B4/50,0) 4",
    ]);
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
      // Of two equal rows the total says which is new: its range could only grow from inside.
      "row-added S!A3 nothing > Item 30, 30",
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

describe("lines that hold only formulas", () => {
  const demand = (years: number): Cells => ({
    ...{ A1: "Year", A2: "Peak flow", B1: 2025, B2: 90 },
    ...Object.fromEntries(
      Array.from({ length: years - 1 }, (_, at) => [String.fromCharCode(66 + at), at + 67]).flatMap(
        ([from, to]) => [
          [`${String.fromCharCode(Number(to))}1`, f(`${from}1+1`)],
          [`${String.fromCharCode(Number(to))}2`, f(`${from}2*1.03`)],
        ],
      ),
    ),
  });
  const flow = (formula: string): Cells => ({ A1: "Design flow", B1: f(formula) });
  const loads = (names: string[]): Cells =>
    Object.fromEntries(
      names.flatMap((name, at) => [
        [`A${at + 2}`, name],
        [`B${at + 2}`, name.charCodeAt(0) + 0.5],
      ]),
    );
  const links = (rows: number[]): Cells =>
    Object.fromEntries(
      rows.flatMap((row, at) => [
        [`A${at + 2}`, f(`Loads!A${row}`)],
        [`B${at + 2}`, f(`Loads!B${row}`)],
      ]),
    );
  const names = ["Alpha", "Bravo", "Delta", "Echo"];
  it.each([
    ["another year", 5, "Demand!C2", "Demand!D2"],
    ["fewer years", 5, "SUM(Demand!C2:E2)", "SUM(Demand!D2:E2)"],
    ["another year when one was removed", 3, "Demand!D2", "Demand!C2"],
  ])("show an edit that names %s", async (_, years, before, after) => {
    const changes = list(
      await books(
        { Demand: demand(4), Basis: flow(before) },
        { Demand: demand(years), Basis: flow(after) },
      ),
    );
    expect(changes.filter((change) => change.startsWith("entered"))).toEqual([
      expect.stringContaining("entered Basis!B1"),
    ]);
  });
  it("show an edited link to them when one was appended", async () => {
    const changes = await books(
      { Loads: loads(names), Summary: links([2, 3, 4, 5]), Basis: flow("Summary!B3") },
      {
        Loads: loads([...names, "Golf"]),
        Summary: links([2, 3, 4, 5, 6]),
        Basis: flow("Summary!B4"),
      },
    );
    expect(changes.changes.map(({ kind, sheet }) => `${kind} ${sheet}`)).toEqual([
      "row-added Loads",
      "row-added Summary",
      "entered Basis",
    ]);
  });
  it("come and go as one change each", async () => {
    const added = await books(
      { Loads: loads(names), Summary: links([2, 3, 4, 5]) },
      {
        Loads: loads(["Alpha", "Bravo", "Charlie", "Delta", "Echo"]),
        Summary: links([2, 3, 4, 5, 6]),
      },
    );
    expect(added.changes.filter(({ sheet }) => sheet === "Summary")).toMatchObject([
      { kind: "row-added", row: 3 },
      // The two rows below it, which now name the next row along.
      ...Array.from({ length: 4 }, () => ({ kind: "moved" })),
    ]);
    const gone = await books(
      { Loads: loads(names), Summary: links([2, 3, 4, 5]) },
      { Loads: loads(names), Summary: links([3, 4, 5]) },
    );
    expect(gone.changes).toMatchObject([{ kind: "row-removed", sheet: "Summary", row: 1 }]);
  });
});

describe("rows that are all alike", () => {
  const motors = (count: number): Cells =>
    Object.fromEntries(
      Array.from({ length: count }, (_, at) => at + 2).flatMap((row) => [
        [`A${row}`, "Motor"],
        [`B${row}`, 1.5],
      ]),
    );
  it.each([
    ["SUM(L!B2:B5)", "SUM(L!B3:B5)"],
    ["L!B2+L!B5", "L!B3+L!B5"],
  ])("hide no edit when one more is written: %s", async (before, after) => {
    const book = (count: number, formula: string) => ({ L: motors(count), T: { A1: f(formula) } });
    expect(list(await books(book(4, before), book(5, after)))).toContainEqual(
      expect.stringContaining("entered T!A1"),
    );
  });
});

describe("formulas that point to a list", () => {
  const list = (values: (number | null)[]): Cells =>
    Object.fromEntries(
      values.flatMap((value, at) =>
        value === null ? [] : [[`A${at + 1}`, "Motor"] as const, [`B${at + 1}`, value] as const],
      ),
    );
  const formulas = (all: string[]): Cells =>
    Object.fromEntries(all.map((formula, at) => [`A${at + 1}`, f(formula)]));
  const edited = async (
    before: (number | null)[],
    after: (number | null)[],
    pairs: (readonly [string, string])[],
  ) => {
    const { changes } = await books(
      { S: list(before), T: formulas(pairs.map(([old]) => old)) },
      { S: list(after), T: formulas(pairs.map(([, now]) => now)) },
    );
    return changes.filter(({ kind }) => kind === "entered").map(({ row }) => pairs[row]![1]);
  };
  it("say which of several equal rows was deleted", async () => {
    expect(await edited([1, 1, 1, 1], [1, 1, 1], [["S!B2*2", "S!#REF!*2"]])).toEqual([]);
  });
  it("say which of several blank rows was deleted", async () => {
    const [before, after] = [
      [5, null, null, null, null, null, 7],
      [5, null, null, null, null, 7],
    ];
    const pairs = [["SUM(S!B3:B8)", "SUM(S!B3:B7)"] as const, ["S!B4*2", "S!B3*2"] as const];
    expect(await edited(before!, after!, pairs)).toEqual([]);
  });
  it("do not hide an edit when a range was lost with its rows", async () => {
    const pairs = [
      ["SUM(S!B3:D4)", "SUM(S!#REF!)"] as const,
      ["SUM(S!B1:D1)", "SUM(S!B1:B1)"] as const,
    ];
    expect(await edited([1, 2, 3, 4], [1, 2], pairs)).toEqual(["SUM(S!B1:B1)"]);
  });
  it("say which of two equal rows is new, whichever way it is read first", async () => {
    const before = [1, 2, 3, null, 4, 5, null, null, 6];
    const pairs = [
      ["S!B4*2", "S!B5*2"] as const,
      ["S!B5*2", "S!B5*2"] as const,
      ["S!B8*2", "S!B8*2"] as const,
      ["SUM(S!B7:B8)", "SUM(S!B8:B8)"] as const,
    ];
    // Row 4 is new, so only the first formula was left alone.
    expect(await edited(before, before.toSpliced(3, 0, 4), pairs)).toEqual([
      "S!B5*2",
      "S!B8*2",
      "SUM(S!B8:B8)",
    ]);
  });
  it("are followed through one list of links to the next", async () => {
    const names = ["Alpha", "Bravo", "Delta", "Echo", "Golf"];
    const linked = (to: string, count: number): Cells =>
      Object.fromEntries(
        Array.from({ length: count }, (_, at) => [`A${at + 1}`, f(`${to}!A${at + 1}`)]),
      );
    const book = (items: string[]) => ({
      S: Object.fromEntries(items.map((item, at) => [`A${at + 1}`, item])),
      One: linked("S", items.length),
      Two: linked("One", items.length),
      Three: linked("Two", items.length),
    });
    const { changes } = await books(
      book(names),
      book(["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Golf"]),
    );
    const whole = changes.filter(({ kind }) => kind !== "moved");
    expect(whole.map(({ kind, sheet, row }) => `${kind} ${sheet} ${row + 1}`)).toEqual([
      "row-added S 3",
      "row-added One 3",
      "row-added Two 3",
      "row-added Three 3",
    ]);
  });
});

describe("the last rows of a sheet, below a blank one", () => {
  const before = { S: { ...column([10, 20, 30, 40]), A8: "Spare", B8: 5 } };
  const without = { S: column([10, 20, 30, 40]) };
  const kinds = async (old: string, now: string) =>
    (await books({ ...before, T: { A1: f(old) } }, { ...without, T: { A1: f(now) } })).changes.map(
      ({ kind, sheet }) => `${kind} ${sheet}`,
    );
  it("take a range along that lay wholly in them", async () => {
    expect(await kinds("SUM(S!B7:B8)", "SUM(S!#REF!)")).toEqual(["row-removed S", "calculated T"]);
  });
  it("shorten a range that ended in them", async () => {
    expect(await kinds("SUM(S!B3:B8)", "SUM(S!B3:B7)")).toEqual(["row-removed S", "calculated T"]);
  });
  // The file is the same whether the blank row went too or somebody shortened the range.
  it("leave a range that ends higher still to be checked", async () => {
    expect(await kinds("SUM(S!B3:B8)", "SUM(S!B3:B6)")).toEqual(["row-removed S", "entered T"]);
  });
});

it("takes formulas along with a row that was cut and put elsewhere", async () => {
  const at = (values: number[], row: number) => ({
    S: { ...column(values, 1), D1: f(`B${row}*2`) },
  });
  const moved = await books(at([10, 20, 30, 40, 50], 2), at([10, 30, 40, 50, 20], 5));
  expect(moved.changes.map(({ kind }) => kind)).toEqual(["moved", "row-removed", "row-added"]);
});

it("lists a column whose rows were fixed, and apart from it one written another way", async () => {
  const book = (range: string) => ({
    Data: { A1: 10, A2: 20 },
    Basis: { A1: f(`SUM(Data!${range})`) },
  });
  const kind = async (before: string, after: string) =>
    list(await books(book(before), book(after))).map((change) => change.split(" ")[0]);
  expect(await kind("A1:A1048576", "A$1:A$1048576")).toEqual(["entered"]);
  expect(await kind("A$1:A1048576", "A1:A$1048576")).toEqual(["entered"]);
  expect(await kind("$A$1:$A$1048576", "$A:$A")).toEqual(["moved"]);
  expect(await kind("A1:A1048576", "A:A")).toEqual([]);
  expect(await kind("A$1:A$1048576", "A1:A1048576")).toEqual(["entered"]);
  const names = [{ All: "Data!A1:A1048576" }, { All: "Data!A$1:A$1048576" }] as const;
  const named = await books(book("A1"), book("A1"), names);
  expect(named.names).toEqual([
    { name: "All", before: "Data!A1:A1048576", after: "Data!A$1:A$1048576" },
  ]);
});

it("lists a whole column fixed with `$` while a column goes in before it", async () => {
  const data = (at: string) => ({ [`${at}1`]: "Load", [`${at}2`]: 5, [`${at}3`]: 4 });
  const { changes, names } = await books(
    { Data: data("A"), Sums: { A1: f("SUM(Data!A1:A1048576)") } },
    {
      Data: { A1: "Code", A2: "P", A3: "L", ...data("B") },
      Sums: { A1: f("SUM(Data!B$1:B$1048576)") },
    },
    [{ All: "Data!A1:A1048576" }, { All: "Data!B$1:B$1048576" }],
  );
  expect(changes.map(({ kind, sheet }) => `${kind} ${sheet}`)).toEqual([
    "column-added Data",
    "entered Sums",
  ]);
  expect(names).toEqual([{ name: "All", before: "Data!A1:A1048576", after: "Data!B$1:B$1048576" }]);
});
it("lists a formula and a name pointed at another whole sheet", async () => {
  const book = (sheet: string) => ({
    ...{ Budget: { A1: 11 }, Actual: { A1: 11 } },
    Basis: { A1: f(`INDEX(${sheet}!$A$1:$XFD$1048576,1,1)`) },
  });
  const result = await books(book("Budget"), book("Actual"), [
    { Model: "Budget!$A$1:$XFD$1048576" },
    { Model: "Actual!$A$1:$XFD$1048576" },
  ]);
  expect(list(result)).toEqual([expect.stringMatching(/^entered Basis!A1 /)]);
  expect(result.names).toMatchObject([{ name: "Model" }]);
});
it("does not blame a formula for a sheet that was deleted", async () => {
  const kept = (formula: string) => ({ A1: 1, B1: f(formula) });
  const result = await books({ S: kept("Old!A1*2"), Old: { A1: 5 } }, { S: kept("#REF!A1*2") });
  expect(result.sheetsRemoved).toEqual(["Old"]);
  expect(result.changes.map(({ kind }) => kind)).toEqual(["calculated"]);
});

it("ignores the noise of adding the same numbers in another order", async () => {
  const cells = (value: number): Book => ({
    names: [],
    sheets: [
      {
        id: "1",
        name: "S",
        cells: [{ row: 0, col: 0, text: "0.3", value, formula: "SUM(B1:B3)" }],
      },
    ],
  });
  expect(compareWorkbooks(cells(0.3), cells(0.1 + 0.2)).changes).toEqual([]);
  expect(compareWorkbooks(cells(0.3), cells(0.3000000001)).changes).toHaveLength(1);
});

describe("array formulas", () => {
  const book = (last: number, formula: ReturnType<typeof f>): Record<string, Cells> => ({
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

it("lists a name that follows its cell apart from those that point elsewhere", async () => {
  const sheet = (rows: readonly number[]) => ({
    S: Object.fromEntries(
      rows.flatMap((value, at) => [
        [`A${at + 1}`, `Rate ${value}`],
        [`B${at + 1}`, value],
      ]),
    ),
  });
  const { names } = await books(sheet([1, 2, 3]), sheet([1, 9, 2, 3]), [
    { First: "S!$B$1", Second: "S!$B$2", Third: "S!$B$3" },
    { First: "S!$B$1", Second: "S!$B$3", Third: "S!$B$2" },
  ]);
  expect(names).toEqual([
    { name: "Second", before: "S!$B$2", after: "S!$B$3", moved: true },
    { name: "Third", before: "S!$B$3", after: "S!$B$2" },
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
