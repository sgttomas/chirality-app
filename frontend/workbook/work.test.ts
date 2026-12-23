import { initWasm } from "@betteroffice/xlsx";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { Cells } from "./testBooks";
import { books, f, list } from "./testChanges";

// Whether one change made to many cells reads as that, and not as rows or columns that moved.

beforeAll(() => initWasm());

const ROWS = Array.from({ length: 40 }, (_, at) => at + 4);
/** A list of loads, `formula` filled down its last column. */
const loads = (formula: (row: number) => string, extra: Cells = {}): Cells => ({
  ...{ A3: "Tag", B3: "Item", C3: "kW", D3: "Load" },
  ...Object.fromEntries(
    ROWS.flatMap((row) => [
      [`A${row}`, `P-${row}`],
      [`B${row}`, row % 2 ? "Pump" : "Fan"],
      [`C${row}`, 5 + (row % 7)],
      [`D${row}`, f(formula(row))],
    ]),
  ),
  ...extra,
});
/** Four factors side by side, or one under the other, all worth the same or not. */
const factors = (across: boolean, alike: boolean): Cells =>
  Object.fromEntries(
    [0, 1, 2, 3].flatMap((at) => {
      const value = alike ? 1.1 : 1 + at / 10;
      return across
        ? [
            [`${"BCDE"[at]!}1`, `Case ${at}`],
            [`${"BCDE"[at]!}2`, value],
          ]
        : [
            [`A${at + 2}`, `Factor ${at}`],
            [`B${at + 2}`, value],
          ];
    }),
  );

describe("a formula changed and filled down", () => {
  const kinds = (changes: readonly string[]) => [...new Set(changes.map((c) => c.split(" ")[0]))];

  it.each([
    ["the next factor", false, false, "$B$3", "$B$4"],
    ["the next factor, worth the same", false, true, "$B$3", "$B$4"],
    ["the factor above", false, false, "$B$4", "$B$3"],
    ["another case", true, false, "C$2", "D$2"],
    ["another case, worth the same", true, true, "C$2", "D$2"],
  ])("is entered in every row when it takes %s", async (_, across, alike, from, to) => {
    const lists = { Factors: factors(across, alike) };
    const result = await books(
      { ...lists, Loads: loads((row) => `C${row}*Factors!${from}`) },
      { ...lists, Loads: loads((row) => `C${row}*Factors!${to}`) },
    );
    const changes = list(result);
    expect(kinds(changes)).toEqual(["entered"]);
    expect(changes).toHaveLength(ROWS.length);
  });
  it("is entered in every row when it takes another column", async () => {
    const book = (col: string) => ({
      Loads: loads((row) => `${col}${row}*2`, {
        E3: "Standby",
        ...Object.fromEntries(ROWS.map((row) => [`E${row}`, 5 + (row % 7)])),
      }),
    });
    const changes = list(await books(book("C"), book("E")));
    expect(kinds(changes)).toEqual(["entered"]);
    expect(changes).toHaveLength(ROWS.length);
  });
  it("is entered in every sheet it was made in, and so is a name that changed too", async () => {
    const book = (at: string) => ({
      Factors: factors(false, false),
      ...Object.fromEntries(
        ["North", "South", "East", "West"].map((name) => [
          name,
          loads((row) => `C${row}*Factors!${at}`),
        ]),
      ),
    });
    const result = await books(book("$B$3"), book("$B$4"), [
      { Rate: "Factors!$B$3" },
      { Rate: "Factors!$B$4" },
    ]);
    expect(kinds(list(result))).toEqual(["entered"]);
    expect(result.changes).toHaveLength(4 * ROWS.length);
    expect(result.names).toEqual([{ name: "Rate", before: "Factors!$B$3", after: "Factors!$B$4" }]);
  });
  it("is still told from a row that went in above the factor", async () => {
    const changes = list(
      await books(
        { Factors: factors(false, false), Loads: loads((row) => `C${row}*Factors!$B$3`) },
        {
          Factors: {
            ...{ A2: "Factor 0", B2: 1, A3: "New", B3: 7, A4: "Factor 1", B4: 1.1 },
            ...{ A5: "Factor 2", B5: 1.2, A6: "Factor 3", B6: 1.3 },
          },
          Loads: loads((row) => `C${row}*Factors!$B$4`),
        },
      ),
    );
    expect(kinds(changes)).toEqual(["row-added", "moved"]);
    expect(changes).toHaveLength(1 + ROWS.length);
  });
});

it("shows a column emptied while a filled formula changed too", async () => {
  const lists = { Factors: factors(false, false) };
  const now = Object.entries(loads((row) => `C${row}*Factors!$B$4`));
  const changes = list(
    await books(
      { ...lists, Loads: loads((row) => `C${row}*Factors!$B$3`) },
      { ...lists, Loads: Object.fromEntries(now.filter(([at]) => !/^B([4-9]|\d\d)$/.test(at))) },
    ),
  );
  expect(changes.filter((change) => !change.startsWith("entered"))).toEqual([]);
  expect(changes).toHaveLength(ROWS.length * 2);
});

it("shows a column emptied while a row went in, and not what refers to either", async () => {
  const plant = (tags: readonly number[], cost: boolean) => {
    const at = tags.map((tag, index) => [tag, index + 2] as const);
    const end = tags.length + 2;
    return {
      Loads: {
        ...{ A1: "Tag", B1: "kW", C1: "Cost", [`A${end}`]: "Total" },
        ...{ [`B${end}`]: f(`SUM(B2:B${end - 1})`), [`C${end}`]: f(`SUM(C2:C${end - 1})`) },
        ...Object.fromEntries(
          at.flatMap(([tag, row]) => [
            [`A${row}`, `P-${tag}`],
            [`B${row}`, 5 + tag],
            ...(cost ? [[`C${row}`, f(`B${row}*120`)] as const] : []),
          ]),
        ),
      },
      Cables: Object.fromEntries(
        at.flatMap(([, row]) => [
          [`A${row}`, f(`Loads!A${row}`)],
          [`B${row}`, f(`Loads!B${row}*1.6`)],
        ]),
      ),
      Summary: { A1: "Cost", B1: f(`Loads!C${end}`) },
    };
  };
  const tags = Array.from({ length: 12 }, (_, at) => at + 1);
  const result = await books(plant(tags, true), plant([1, 2, 3, 99, ...tags.slice(3)], false));
  expect(list(result).filter((change) => !/^(calculated|moved) /.test(change))).toEqual([
    ...[2, 3, 4].map((row) => expect.stringMatching(`^entered Loads!C${row} .* > nothing$`)),
    expect.stringMatching(/^row-added Loads!A5 /),
    ...tags
      .slice(3)
      .map((tag) => expect.stringMatching(`^entered Loads!C${tag + 2} .* > nothing$`)),
    expect.stringMatching(/^row-added Cables!A5 /),
  ]);
});

it("shows results pasted as values where another column took over", async () => {
  const rates = (first: Cells[string], second: number, col: string): Cells => ({
    ...{ A1: "Item", B1: "Base", C1: "Existing", D1: "New", F1: "Load", H1: "Factor", H2: 0.9 },
    ...Object.fromEntries(
      [2, 3, 4, 5, 6, 7].flatMap((row) => [
        [`A${row}`, `P-${row}`],
        [`B${row}`, 8 + row],
        [`C${row}`, first],
        [`D${row}`, second],
        [`F${row}`, f(`B${row}*${col}${row}`)],
      ]),
    ),
  });
  const result = await books({ Rates: rates(f("$H$2"), 0.9, "C") }, { Rates: rates(0.9, 1, "D") });
  expect(result.changes.map(({ kind }) => kind)).toEqual(
    Array.from({ length: 18 }, () => "entered"),
  );
});

const links = (sheet: string) =>
  Object.fromEntries(
    [2, 3, 4, 5].flatMap((row) => [
      [`A${row}`, `Tag ${row}`],
      [`B${row}`, f(`${sheet}!C${row}`)],
    ]),
  );

it("lists a formula typed over on a renamed sheet that an untouched copy stands beside", async () => {
  const plan = {
    A1: "Item",
    ...Object.fromEntries(
      [2, 3, 4, 5, 6].flatMap((row) => [
        [`A${row}`, `P-${row}`],
        [`B${row}`, 10 * row],
        [`C${row}`, f(`B${row}*0.5`)],
      ]),
    ),
  };
  const typed = { C2: 11, C3: 17, C4: 23, C5: 29, C6: 31 };
  const { changes, sheetsRenamed, sheetsAdded } = await books(
    { Summary: links("Plan"), Plan: plan },
    { Summary: links("Current"), Current: { ...plan, ...typed }, Archive: plan },
  );
  expect({ sheetsRenamed, sheetsAdded }).toEqual({
    sheetsRenamed: [{ before: "Plan", after: "Current" }],
    sheetsAdded: ["Archive"],
  });
  expect(changes.filter(({ kind }) => kind === "entered")).toMatchObject(
    Object.values(typed).map((value, at) => ({
      ...{ sheet: "Current", row: at + 1, col: 2 },
      ...{ before: { formula: `=B${at + 2}*0.5` }, after: { text: String(value) } },
    })),
  );
});

it("keeps a renamed sheet apart from a new one that its callers now name", async () => {
  const list = (words: readonly string[], from: number) =>
    Object.fromEntries(
      words.flatMap((word, at) => [
        [`A${at + 1}`, word],
        [`C${at + 1}`, from + at],
      ]),
    );
  const pumps = list(["Item", "Pump", "Fan", "Mixer", "Crane"], 10);
  const { sheetsRenamed, sheetsAdded } = await books(
    { Summary: links("Plan"), Plan: pumps },
    {
      Summary: links("Areas"),
      Areas: list(["Room", "Hall", "Store", "Office", "Yard"], 60),
      Archive: pumps,
    },
  );
  expect({ sheetsRenamed, sheetsAdded }).toEqual({
    sheetsRenamed: [{ before: "Plan", after: "Archive" }],
    sheetsAdded: ["Areas"],
  });
});

it("follows a rename by two links that a new heading moved down", async () => {
  const { sheetsRenamed, changes } = await books(
    {
      Duty: { A1: f("Pumps!A1"), A2: f("Control!A1"), B1: "Primary", B2: "Auxiliary" },
      Pumps: { A1: f("6*7") },
      Control: { A1: 3 },
    },
    {
      Duty: {
        ...{ A1: "Design", A2: f("Flow!A1"), A3: f("Control!A1") },
        ...{ B1: "Station", B2: "Primary", B3: "Auxiliary" },
      },
      Flow: { A1: 42 },
      Control: { A1: 3 },
    },
  );
  expect(sheetsRenamed).toEqual([{ before: "Pumps", after: "Flow" }]);
  expect(changes).toContainEqual(expect.objectContaining({ sheet: "Flow", kind: "entered" }));
});

it.each([1, 2])("lists results pasted over last year's formulas, %i years added", async (more) => {
  const letters = "BCDEFGH";
  const year = (at: number): Cells => {
    const col = letters[at]!;
    const formulas = [2, 3, 4, 5].map((by) => [`${col}${by + 1}`, f(`${col}2*${by}`)]);
    return { [`${col}1`]: 2022 + at, [`${col}2`]: 10, ...Object.fromEntries(formulas) };
  };
  const years = (count: number): Cells =>
    Object.assign(
      { A1: "Year", A2: "Flow", A3: "Loss", A4: "Base", A5: "Cost", A6: "Price" },
      ...Array.from({ length: count }, (_, at) => year(at)),
    );
  const { changes } = await books(
    { Estimate: years(5) },
    { Estimate: { ...years(5 + more), F3: 20, F4: 30 } },
  );
  expect(changes.filter(({ kind }) => kind === "entered")).toMatchObject([
    { row: 2, col: 5, before: { formula: "=F2*2" }, after: { text: "20" } },
    { row: 3, col: 5, before: { formula: "=F2*3" }, after: { text: "30" } },
  ]);
  expect(changes.filter(({ kind }) => kind === "column-added")).toHaveLength(more);
});

it("lists results pasted into the first year when one goes in before it", async () => {
  const year = (col: string, number: number): Cells => ({
    ...{ [`${col}1`]: number, [`${col}2`]: 10 },
    ...Object.fromEntries([2, 3, 4, 5].map((by) => [`${col}${by + 1}`, f(`${col}2*${by}`)])),
  });
  const names = { A1: "Year", A2: "Flow", A3: "Loss", A4: "Base", A5: "Cost", A6: "Price" };
  const { changes } = await books(
    { Estimate: { ...names, ...year("B", 2022), ...year("C", 2023) } },
    {
      Estimate: {
        ...{ ...names, ...year("B", 2021), ...year("C", 2022), ...year("D", 2023) },
        ...{ C3: 20, C4: 30 },
      },
    },
  );
  expect(changes.filter(({ kind }) => kind === "entered")).toMatchObject([
    { row: 2, col: 2, after: { text: "20" } },
    { row: 3, col: 2, after: { text: "30" } },
  ]);
});

it("prices one value filled down a new column as it does in one that was there", async () => {
  const rows = Array.from({ length: 9 }, (_, at) => at + 2);
  const items = (last: string) =>
    Object.fromEntries(
      rows.flatMap((row) => [
        [`A${row}`, `P-${row}`],
        [`B${row}`, 7 * row],
        [`${last}${row}`, f(`B${row}*0.8`)],
      ]),
    );
  const phases = Object.fromEntries(rows.map((row) => [`C${row}`, 3]));
  const result = await books(
    { Loads: { A1: "Tag", B1: "Rated", C1: "Used", ...items("C") } },
    {
      Loads: { A1: "Tag", B1: "Rated", C1: "Phase", D1: "Used", ...items("D"), ...phases, D5: 99 },
    },
  );
  expect(list(result)).toEqual([
    expect.stringMatching(/^column-added Loads!C1 /),
    "entered Loads!D5 =B5*0.8 28 > 99",
  ]);
});
