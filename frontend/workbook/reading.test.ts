import { initWasm } from "@betteroffice/xlsx";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { compareWorkbooks } from "./compare";
import { pumpStation, type Cells } from "./testBooks";
import { books, f, list, open } from "./testChanges";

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
  const basis = { Basis: { A1: "Design flow", B1: f("Demand!F2") } };
  it.each([
    ["a flow", { E2: 120 }, "entered Demand!E2 =D2*1.03 98.34543 > 120"],
    ["the number already there", { E3: 2 }, "entered Demand!E3 =ROUNDUP(E2/50,0) 2 > 2"],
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
