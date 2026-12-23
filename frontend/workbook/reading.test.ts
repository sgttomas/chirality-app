import { initWasm } from "@betteroffice/xlsx";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { compareWorkbooks, type Book, type BookCell } from "./compare";
import { pumpStation, writeBook, type Cells } from "./testBooks";
import { books, column, f, list, open } from "./testChanges";

// Whether the comparison finds the account of a workbook that took the least work.

beforeAll(() => initWasm());

const done = (changes: readonly string[]) =>
  changes.filter((change) => !/^(calculated|moved) /.test(change));

describe("a table whose formulas each build on the one before", () => {
  const letters = "ABCDEFGH";
  /** A first year typed in and the rest carried across, `typed` over what the formulas give. */
  const demand = (years: number, typed: Cells = {}): Cells => ({
    ...{ A1: "Year", A2: "Peak flow", A3: "Pumps", B1: 2025, B2: 90, B3: f("ROUNDUP(B2/50,0)") },
    ...Object.fromEntries(
      Array.from({ length: years - 1 }, (_, at) => [letters[at + 1]!, letters[at + 2]!]).flatMap(
        ([from, to]) => [
          [`${to}1`, f(`${from}1+1`)],
          [`${to}2`, f(`${from}2*1.03`)],
          [`${to}3`, f(`ROUNDUP(${to}2/50,0)`)],
        ],
      ),
    ),
    ...typed,
  });
  const basis = {
    Basis: { A1: "Design flow", B1: f("Demand!F2"), A2: "All", B2: f("SUM(Demand!B2:F2)") },
  };
  it.each([
    ["a flow", { E2: 120 }, "entered Demand!E2 =D2*1.03 98.34543 > 120"],
    ["the number already there", { E3: 2 }, "entered Demand!E3 =ROUNDUP(E2/50,0) 2 > 2"],
    ["the first year worked out", { C3: 4 }, "entered Demand!C3 =ROUNDUP(C2/50,0) 2 > 4"],
  ])("shows %s typed over when a year was added at its end", async (_, typed, entered) => {
    const result = await books(
      { Demand: demand(5), ...basis },
      { Demand: demand(6, typed), ...basis },
    );
    expect(done(list(result))).toEqual([
      expect.stringMatching(/^column-added Demand!G1 /),
      entered,
    ]);
  });
  it("shows the first year worked out typed over, whatever else refers to the table", async () => {
    const years = (count: number, typed: Cells = {}): Record<string, Cells> => ({
      Demand: {
        ...{ B1: 2025, B2: 90, B3: f("B2*2.5") },
        ...Object.fromEntries(
          [..."CDEFGHI"].slice(0, count - 1).flatMap((to, at) => [
            [`${to}1`, f(`${"BCDEFGH"[at]!}1+1`)],
            [`${to}2`, f(`${"BCDEFGH"[at]!}2*1.03`)],
            [`${to}3`, f(`${to}2*2.5`)],
          ]),
        ),
        ...typed,
      },
      Basis: { B1: f("Demand!G3"), B2: f("AVERAGE(Demand!B2:H2)") },
    });
    const result = await books(years(7), years(8, { C3: 42.5 }));
    expect(done(list(result))).toEqual([
      expect.stringMatching(/^column-added Demand!I1 /),
      expect.stringMatching(/^entered Demand!C3 =C2\*2.5 .* > 42.5$/),
    ]);
  });
  it("shows a changed factor when a row went into another sheet too", async () => {
    const inputs = (extra: Cells): Cells => ({ A1: "Inputs", A2: "Voltage", B2: 480, ...extra });
    const rates = (row: number, cells: Cells): Cells =>
      Object.fromEntries(
        Object.entries(cells).map(([at, cell]) => [
          at,
          typeof cell === "object" && "formula" in cell
            ? f(cell.formula.replace("1.03", `Inputs!$B$${row}`))
            : cell,
        ]),
      );
    const result = await books(
      { Inputs: inputs({ A3: "Growth", B3: 1.03 }), Demand: rates(3, demand(5)) },
      {
        Inputs: inputs({ A3: "Margin", B3: 0.1, A4: "Growth", B4: 1.03 }),
        Demand: { ...rates(4, demand(6)), D2: f("C2*Inputs!$B$4*1.1") },
      },
    );
    expect(done(list(result))).toEqual([
      "row-added Inputs!A3 nothing > Margin, 0.1",
      expect.stringMatching(/^column-added Demand!G1 /),
      expect.stringMatching(/^entered Demand!D2 =C2\*Inputs!\$B\$3 .* > =C2\*Inputs!\$B\$4\*1.1 /),
    ]);
  });
});

it.each([
  ["in the middle", 4],
  ["in the last year before it", 6],
])("shows a formula typed over %s when a year was added to equal ones", async (_, row) => {
  const years = (count: number, typed: Cells = {}): Cells => ({
    ...{ A1: "Year", B1: "Flow", C1: "Loss" },
    ...Object.fromEntries(
      Array.from({ length: count }, (_, at) => at + 2).flatMap((row) => [
        [`A${row}`, row === 2 ? 2020 : f(`A${row - 1}+1`)],
        [`B${row}`, 10],
        [`C${row}`, f(`B${row}*0.3`)],
      ]),
    ),
    ...typed,
  });
  const result = await books({ Demand: years(5) }, { Demand: years(6, { [`C${row}`]: 3 }) });
  expect(list(result)).toEqual([
    `entered Demand!C${row} =B${row}*0.3 3 > 3`,
    expect.stringMatching(/^row-added Demand!A7 /),
  ]);
});

describe("a list of links to another list", () => {
  const names = ["Alpha", "Bravo", "Delta", "Echo", "Foxtrot", "Golf", "Hotel", "India"];
  const after = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel"];
  const book = (items: string[], fed: string, sheets = 1): Record<string, Cells> => ({
    List: Object.fromEntries(
      items.flatMap((item, at) => [
        [`A${at + 2}`, item],
        [`B${at + 2}`, item.charCodeAt(0) + 0.5],
      ]),
    ),
    ...Object.fromEntries(
      Array.from({ length: sheets }, (_, step): [string, Cells] => [
        `L${"abcdefghi"[step]!}x`,
        Object.fromEntries(
          items.flatMap((_, at) =>
            ["A", "B"].map((col) => [
              `${col}${at + 2}`,
              f(`${step ? `L${"abcdefghi"[step - 1]!}x` : "List"}!${col}${at + 2}`),
            ]),
          ),
        ),
      ]),
    ),
    Feeder: { A1: "Governing load", B1: f(`Lax!B${items.indexOf(fed) + 2}`) },
  });
  const lines = (sheet: string) => [
    `row-added ${sheet}!A4 nothing > Charlie, 67.5`,
    `row-removed ${sheet}!A9 India, 73.5 > nothing`,
  ];
  it("shows one item added and another removed as just that", async () => {
    const result = await books(book(names, "Golf"), book(after, "Golf"));
    expect(done(list(result))).toEqual([...lines("List"), ...lines("Lax")]);
  });
  it("shows a link to it that somebody repointed at the same time", async () => {
    const result = await books(book(names, "Golf"), book(after, "Echo"));
    expect(done(list(result))).toEqual([
      ...lines("List"),
      ...lines("Lax"),
      "entered Feeder!B1 =Lax!B7 71.5 > =Lax!B6 69.5",
    ]);
  });
  it.each(["B3", "B4", "B5", "B9"])("shows %s edited when a row went in", async (cell) => {
    const now = book([...after, "India"], "Golf");
    const Lax: Cells = { ...now["Lax"], [cell]: f(`List!${cell}*1.1`) };
    const changes = done(list(await books(book(names, "Golf"), { ...now, Lax })));
    expect(changes).toContainEqual(expect.stringMatching(/^row-added List!A4 /));
    // Row 4 is the new one, so what was typed there is part of it.
    expect(changes.filter((change) => change.startsWith("entered"))).toEqual(
      cell === "B4" ? [] : [expect.stringMatching(new RegExp(`^entered Lax!${cell} `))],
    );
  });
  it.each(["in order", "in reverse"])("is followed through nine such lists %s", async (order) => {
    const [before, now] = [book(names, "Golf", 9), book([...after, "India"], "Golf", 9)].map(
      (all) => (order === "in order" ? all : Object.fromEntries(Object.entries(all).toReversed())),
    );
    expect(done(list(await books(before!, now!)))).toHaveLength(10);
  });
});

it("does not take one section's total for another's", async () => {
  const section = (
    from: number,
    name: string,
    loads: number[],
  ): [string, string | number | { formula: string }][] => [
    [`A${from}`, name],
    ...loads.flatMap((load, at): [string, string | number][] => [
      [`A${from + at + 1}`, `${name} ${at + 1}`],
      [`B${from + at + 1}`, load],
    ]),
    [`A${from + loads.length + 1}`, "Total"],
    [`B${from + loads.length + 1}`, f(`SUM(B${from + 1}:B${from + loads.length})`)],
  ];
  const loads = (...sections: ReturnType<typeof section>[]) => Object.fromEntries(sections.flat());
  const result = await books(
    {
      Loads: loads(section(1, "Intake", [15, 15.5]), section(5, "Transfer", [30, 31])),
      Basis: { A1: "Governing", B1: f("Loads!B4") },
    },
    {
      Loads: loads(section(1, "Transfer", [30, 31]), section(5, "Ventilation", [2.2, 2.4, 2.6])),
      Basis: { A1: "Governing", B1: f("Loads!B9") },
    },
  );
  expect(list(result)).toContain("entered Basis!B1 =Loads!B4 30.5 > =Loads!B9 7.2");
});

describe("a sheet that was renamed", () => {
  it("is still compared when a column went into it", async () => {
    const [before, after] = [
      open(await pumpStation({})),
      open(await pumpStation({ loadsName: "Load list", addedColumn: true, allowance: true })),
    ];
    const result = compareWorkbooks(before, after);
    expect(result.sheetsRenamed).toEqual([{ before: "Loads", after: "Load list" }]);
    expect(done(list(result))).toEqual([
      expect.stringMatching(/^column-added Load list!E1 /),
      expect.stringMatching(/^entered Load list!G7 =C7\*D7\*E7 .* > =C7\*D7\*F7\*1.1 /),
    ]);
  });
  it("is told from one like it that was deleted", async () => {
    const pump = (flow: number, head: number): Cells => ({
      ...{ A1: "Pump", A2: "Flow", B2: flow, A3: "Head", B3: head, A4: "Efficiency", B4: 0.75 },
      ...{ A5: "Density", B5: 1000, A6: "Power", B6: f("B2*B3*B5/B4") },
    });
    const { sheetsRemoved, sheetsRenamed, changes } = await books(
      { "Pump A": pump(51, 21), "Pump B": pump(52, 22) },
      { "Pump 1": pump(52, 22) },
    );
    expect({ sheetsRemoved, sheetsRenamed, changes }).toEqual({
      sheetsRemoved: ["Pump A"],
      sheetsRenamed: [{ before: "Pump B", after: "Pump 1" }],
      changes: [],
    });
  });
  it("is told from a copy of it by what its formulas name", async () => {
    const pump = (col: string): Cells => ({
      ...{ A1: "Flow", B1: f(`Inputs!${col}1`), A2: "Head", B2: f(`Inputs!${col}2`) },
      ...{ A3: "Duty", B3: f("B1*B2") },
    });
    const Inputs = { A1: 10, B1: 20, C1: 7, A2: 30, B2: 40, C2: 8 };
    // The rows of the summary moved up, so its formulas now name another pump in the same cell.
    const summary = (names: readonly string[]): Cells =>
      Object.fromEntries(names.map((name, at) => [`A${at + 1}`, f(`'${name}'!B3`)]));
    const rest = { Inputs, "Pump C": pump("C") };
    const result = await books(
      {
        ...{ ...rest, "Pump A": pump("A"), "Pump B": pump("B") },
        Summary: summary(["Pump A", "Pump B", "Pump C"]),
      },
      { ...rest, "Pump 1": pump("B"), Summary: summary(["Pump 1", "Pump C"]) },
    );
    expect(result).toMatchObject({
      sheetsRemoved: ["Pump A"],
      sheetsRenamed: [{ before: "Pump B", after: "Pump 1" }],
    });
    expect(done(list(result))).toEqual([expect.stringMatching(/^row-removed Summary!A1 /)]);
  });
  it("is told from its twin by the formulas that name it", async () => {
    const pump = { A1: "Flow", B1: 51, A2: "Head", B2: 21, A3: "Duty", B3: f("B1*B2") };
    const result = await books(
      { "Pump A": pump, "Pump B": pump, Summary: { A1: f("'Pump A'!B1"), A2: f("'Pump B'!B3") } },
      { "Pump 1": pump, Summary: { A1: f("#REF!B1"), A2: f("'Pump 1'!B3") } },
    );
    expect(result).toMatchObject({
      sheetsRemoved: ["Pump A"],
      sheetsRenamed: [{ before: "Pump B", after: "Pump 1" }],
    });
  });
  it("is told by what it holds when the only formula naming it names a new one", async () => {
    const loads = (rating: number) => ({
      ...column([1, 2, 3, 4, 5, 6]),
      ...{ A9: "Largest", B9: rating, A10: "Total", B10: f("SUM(B3:B9)") },
    });
    const result = await books(
      { Summary: { A1: "Load", B1: f("Loads!B10") }, Loads: loads(14) },
      {
        Summary: { A1: "Load", B1: f("Cables!B2") },
        "Loads rev B": loads(99),
        Cables: { A1: "Cable", B1: 40, A2: "Total", B2: f("B1*2") },
      },
    );
    expect(result.sheetsRenamed).toEqual([{ before: "Loads", after: "Loads rev B" }]);
    expect(done(list(result))).toEqual([
      expect.stringMatching(/^entered Summary!B1 =Loads!B10 .* > =Cables!B2 80$/),
      "entered Loads rev B!B9 14 > 99",
    ]);
  });
  it("is followed when the formulas that name it moved down a row", async () => {
    const links = (name: string, row: number) => ({
      [`A${row}`]: f(`${name}!A1`),
      [`B${row}`]: f(`${name}!A1*2`),
      [`C${row}`]: f(`${name}!A1`),
    });
    const result = await books(
      { Pumps: { A1: f("6*7") }, Duty: links("Pumps", 1) },
      { Flow: { A1: 42 }, Duty: { A1: "Design", ...links("Flow", 2) } },
    );
    expect(result.sheetsRenamed).toEqual([{ before: "Pumps", after: "Flow" }]);
    expect(done(list(result))).toEqual([
      "entered Flow!A1 =6*7 42 > 42",
      expect.stringMatching(/^row-added Duty!A1 /),
    ]);
  });
});

it("follows a range whose first column gave way to one inserted beside it", async () => {
  const table = (letters: string[], totals: string[]): Record<string, Cells> => ({
    S: Object.fromEntries(
      letters.flatMap((name, at) =>
        [1, 2, 3, 4].map((row) => [
          `${"ABCDE"[at]!}${row}`,
          row === 1 ? `Case ${name}` : name.charCodeAt(0) * 10 + row,
        ]),
      ),
    ),
    T: Object.fromEntries(totals.map((formula, at) => [`A${at + 1}`, f(formula)])),
  });
  const result = await books(
    table(["K", "L", "M", "N"], ["S!B2*2", "S!B3*2", "S!B4*2", "SUM(S!B2:D2)"]),
    // The new column went in after B, then B was deleted, so Excel starts the range at the new one.
    table(["K", "X", "M", "N"], ["S!#REF!*2", "S!#REF!*2", "S!#REF!*2", "SUM(S!B2:D2)"]),
  );
  expect(done(list(result))).toEqual([
    expect.stringMatching(/^column-added S!B1 /),
    expect.stringMatching(/^column-removed S!B1 /),
  ]);
});

describe("a sheet of links", () => {
  const source: Cells = { A1: 10, A2: 20, A3: 30, A4: 40, A5: 50 };
  const book = (links: (string | number)[], row: number) => ({
    S: source,
    L: Object.fromEntries(
      links.map((link, at) => [`A${at + 1}`, typeof link === "number" ? link : f(`S!${link}`)]),
    ),
    T: { A1: "Duty", B1: f(`L!A${row}`), A2: "Total", B2: f(`L!A${row}*3`) },
  });
  const before = book(["A1", "A2", "A3", "A4"], 2);
  it.each([
    ["typed over", 20, "A5", "entered L!A3 =S!A2 20 > 20"],
    ["pointed elsewhere", "A5", "A2", "entered L!A3 =S!A2 20 > =S!A5 50"],
  ])("shows a link %s when a row went in above it", async (_, now, added, entered) => {
    const result = await books(before, book(["A1", added, now, "A3", "A4"], 3));
    expect(done(list(result))).toEqual([expect.stringMatching(/^row-added L!A2 /), entered]);
  });
  it("shows one row deleted from thousands that repeat", async () => {
    const links = (from: number) => ({
      S: source,
      L: Object.fromEntries(
        Array.from({ length: 2_200 - from }, (_, at) => [
          `A${at + 1}`,
          f(`S!A${1 + ((at + from) % 2)}`),
        ]),
      ),
    });
    const result = await books(links(0), links(1));
    expect(list(result)).toEqual(["row-removed L!A1 10 > nothing"]);
  });
  it("shows most rows deleted, and not the columns they ran through", async () => {
    const list = (rows: number): Cells =>
      Object.fromEntries(
        Array.from({ length: rows }, (_, at) => [
          [`A${at + 1}`, `Item ${at + 1}`],
          [`B${at + 1}`, at + 0.5],
        ]).flat(),
      );
    const { changes } = await books(
      { S: list(12), T: { A1: f("S!B5*2") } },
      { S: list(2), T: { A1: f("S!#REF!*2") } },
    );
    expect(changes.map(({ kind }) => kind)).toEqual([
      ...Array.from({ length: 10 }, () => "row-removed"),
      "calculated",
    ]);
  });
  it("shows a row added to two lists that link to each other", async () => {
    const lists = (values: number[]): Record<string, Cells> => {
      const rows = (cells: (row: number) => [string, string][]) =>
        Object.fromEntries(
          values.flatMap((_, at) => cells(at + 1).map(([key, link]) => [key, f(link)])),
        );
      return {
        Data: Object.fromEntries(values.map((value, at) => [`A${at + 1}`, value])),
        One: rows((row) => [
          [`A${row}`, `Data!A${row}`],
          [`B${row}`, `Two!B${row}`],
        ]),
        Two: rows((row) => [
          [`A${row}`, `One!A${row}`],
          [`B${row}`, `One!A${row}*2`],
        ]),
      };
    };
    const result = await books(lists([10, 20, 30, 40]), lists([10, 20, 25, 30, 40]));
    expect(done(list(result))).toEqual([
      "row-added Data!A3 nothing > 25",
      "row-added One!A3 nothing > 25, 50",
      "row-added Two!A3 nothing > 25, 50",
    ]);
  });
});

describe("blank rows and columns", () => {
  const cells = { A1: "Pump", B1: 10, A2: "Valve", B2: 20 };
  it("show where they were put between filled ones", async () => {
    const rows = await books({ S: cells }, { S: { A1: "Pump", B1: 10, A4: "Valve", B4: 20 } });
    expect(rows.changes).toMatchObject([{ kind: "row-added", row: 1, through: 2 }]);
    const cols = await books({ S: cells }, { S: { A1: "Pump", C1: 10, A2: "Valve", C2: 20 } });
    expect(cols.changes).toMatchObject([{ kind: "column-added", col: 1, through: 1 }]);
    const gone = await books(
      { S: { A1: "Pump", A5: "Valve" } },
      { S: { A1: "Pump", A2: "Valve" } },
    );
    expect(gone.changes).toMatchObject([{ kind: "row-removed", row: 1, through: 3 }]);
  });
});

describe("a row deleted above a blank one", () => {
  const totals = (formula: string): Cells =>
    Object.fromEntries(Array.from({ length: 30 }, (_, at) => [`A${at + 1}`, f(formula)]));
  it.each([
    ["", {}, {}],
    [", though both hold the same unit", { C3: "kW" }, { C4: "kW" }],
  ])("is told from another put in below it%s", async (_, old, now) => {
    const rows = { A1: "Item", B1: "kW", A2: "Pump", B2: 10, C2: "kW", A5: "Valve", B5: 30 };
    const { changes } = await books(
      { S: { ...rows, A3: "Motor", B3: 20, ...old }, T: totals("SUM(S!B2:B4)") },
      { S: { ...rows, A4: "Fan", B4: 25, ...now }, T: totals("SUM(S!B2:B3)") },
    );
    expect(changes.map(({ kind, sheet, row }) => `${kind} ${sheet} ${row + 1}`)).toEqual([
      "row-removed S 3",
      "row-added S 4",
      ...Array.from({ length: 30 }, (_, at) => `calculated T ${at + 1}`),
    ]);
  });
  it("leaves the next row where it can be followed, renamed or not", async () => {
    const rows = { A1: "Item", B1: "Cost", C1: "Factor", A2: "Pump", B2: 40, C2: 1 };
    const last = { A6: "Valve", B6: 30, C6: 2 };
    const result = await books(
      {
        S: { ...rows, A3: "Motor", B3: 25, A5: "Allowance", B5: 10, ...last },
        T: { A1: "Total", B1: f("S!B5") },
      },
      {
        S: { ...rows, A4: "Contingency", B4: 5, ...last },
        T: { A1: "Total", B1: f("S!B4") },
      },
    );
    expect(list(result)).toEqual([
      expect.stringMatching(/^row-removed S!A3 Motor/),
      "entered S!A4 Allowance > Contingency",
      "entered S!B4 10 > 5",
      expect.stringMatching(/^row-added S!A5 /),
      "calculated T!B1 =S!B5 10 > =S!B4 5",
    ]);
  });
});

describe("a range", () => {
  const items: Cells = { A1: 10, A2: 20, A3: 30 };
  const one = async (before: string, after: string) =>
    done(list(await books({ S: items, T: { A1: f(before) } }, { S: items, T: { A1: f(after) } })));
  it("is the same written from either end, or for a whole column", async () => {
    expect(await one("SUM(S!A3:A1)", "SUM(S!A3:A1)")).toEqual([]);
    expect(await one("SUM(S!A1:A1048576)", "SUM(S!A:A)")).toEqual([]);
  });
  it("written backwards shows when it is lost", async () => {
    const lost = await one("IFERROR(SUM(S!A3:A1),60)", "IFERROR(SUM(S!#REF!),60)");
    expect(lost).toEqual([expect.stringMatching(/^entered T!A1 .* 60 > .* 60$/)]);
  });
  it("covering all rows stays put when one goes in at the top", async () => {
    const result = await books(
      { S: items, T: { A1: f("SUM(S!A1:A1048576)") } },
      { S: { A1: 5, A2: 10, A3: 20, A4: 30 }, T: { A1: f("SUM(S!A1:A1048576)") } },
    );
    expect(done(list(result))).toEqual(["row-added S!A1 nothing > 5"]);
  });
  it("is told apart from others lost with a column when its last row went", async () => {
    const table = (rows: number, letters: string): Cells =>
      Object.fromEntries(
        Array.from({ length: rows }, (_, at) => (at === 7 ? 9 : at + 1)).flatMap((row) =>
          row === 9 && rows === 7
            ? []
            : [...letters].map((name, col) => [
                `${"ABCDE"[col]!}${row}`,
                col === 0 ? `Item ${row}` : row * 10 + name.charCodeAt(0) / 100,
              ]),
        ),
      );
    // Row 8 is blank. Row 9 went, and column C with every cell the last two formulas named.
    const before = {
      S: table(8, "ABCDE"),
      T: { A1: f("SUM(S!B4:E9)"), A2: f("S!C8"), A3: f("S!C8*2") },
    };
    const after = {
      S: table(7, "ABDE"),
      T: { A1: f("SUM(S!B4:D8)"), A2: f("S!#REF!"), A3: f("S!#REF!*2") },
    };
    expect(done(list(await books(before, after)))).toEqual([
      expect.stringMatching(/^column-removed S!C1 /),
      expect.stringMatching(/^row-removed S!A9 /),
    ]);
  });
});

it("shows a range cut short, though a lost reference named the blank row above it", async () => {
  // Column B went, and row 4. Row 3 is blank, and B3 was lost with its column, not with its row.
  const result = (end: string) =>
    books(
      {
        L: { A1: 10, B1: 20, C1: 30, A2: 40, B2: 50, C2: 60, A4: 70, B4: 80, C4: 90 },
        T: { A1: f("L!B3"), A2: f("SUM(L!A1:C4)") },
      },
      { L: { A1: 10, B1: 30, A2: 40, B2: 60 }, T: { A1: f("L!#REF!"), A2: f(`SUM(L!A1:${end})`) } },
    );
  const entered = async (end: string) =>
    list(await result(end)).filter((change) => change.startsWith("entered"));
  expect(await entered("B3")).toEqual([]);
  expect(await entered("B2")).toEqual([expect.stringMatching(/^entered T!A2 /)]);
});

it("shows thousands of rows deleted at once, each with a link lost", { timeout: 15_000 }, () => {
  const cell = (row: number, value: string | number, formula: string | null = null): BookCell => ({
    ...{ row, col: 0, text: String(value), value, formula },
    ...(value === "#REF!" && { error: true }),
  });
  const rows = Array.from({ length: 45_000 }, (_, at) => at + 1);
  const book = (loads: readonly BookCell[], links: readonly BookCell[]): Book => ({
    names: [],
    sheets: [
      { id: "1", name: "S", cells: [cell(0, "Load"), ...loads] },
      { id: "2", name: "T", cells: links },
    ],
  });
  const { changes } = compareWorkbooks(
    book(
      rows.map((row) => cell(row, 1)),
      rows.map((row) => cell(row, 1, `S!A${row + 1}`)),
    ),
    book(
      [],
      rows.map((row) => cell(row, "#REF!", "S!#REF!")),
    ),
  );
  expect(new Set(changes.map(({ kind, sheet }) => `${kind} ${sheet}`))).toEqual(
    new Set(["row-removed S", "calculated T"]),
  );
});

it("follows a renamed sheet whose only cell was typed over", async () => {
  const book = (name: string, cell: Cells[string]) => ({
    [name]: { A1: cell },
    Duty: { A1: "Flow", B1: f(`${name}!A1`) },
  });
  const result = await books(book("Pumps", f("6*7")), book("Loads", 42));
  expect(result.sheetsRenamed).toEqual([{ before: "Pumps", after: "Loads" }]);
  expect(done(list(result))).toEqual(["entered Loads!A1 =6*7 42 > 42"]);
});
