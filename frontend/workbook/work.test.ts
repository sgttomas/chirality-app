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

/** Twelve items with a rating, and four results filled down beside it. */
const schedule = (tag: string, from: number, by: readonly number[]): Cells =>
  Object.fromEntries(
    Array.from({ length: 12 }, (_, at) => at + 2).flatMap((row) => [
      ...[
        [`A${row}`, `${tag}-${from + row}`],
        [`B${row}`, from + 3 * row],
      ],
      ...by.map((factor, at) => [`${"CDEF"[at]!}${row}`, f(`${"BCDE"[at]!}${row}*${factor}`)]),
    ]),
  );

it("keeps a renamed sheet apart from a new one that its callers now name", async () => {
  const pumps = schedule("P", 100, [0.8, 2.1, 1.25, 0.05]);
  const { sheetsRenamed, sheetsAdded, changes } = await books(
    { Summary: links("Pumps"), Pumps: pumps },
    {
      Summary: links("Fans"),
      Fans: schedule("EF", 300, [1.7, 2.4, 1.5, 0.12]),
      Superseded: { ...pumps, C4: 9.9 },
    },
  );
  expect({ sheetsRenamed, sheetsAdded }).toEqual({
    sheetsRenamed: [{ before: "Pumps", after: "Superseded" }],
    sheetsAdded: ["Fans"],
  });
  expect(changes.filter(({ kind }) => kind === "entered")).toMatchObject([
    ...[2, 3, 4, 5].map((row) => ({ sheet: "Summary", row: row - 1, col: 1 })),
    { sheet: "Superseded", row: 3, col: 2 },
  ]);
});

it("reads a row as rewritten when its words and its link both changed", async () => {
  const loads = schedule("P", 100, [0.8]);
  const summary = (word: string, link: string) => ({ A1: "Area", A2: word, B2: f(link) });
  const { changes } = await books(
    { Summary: summary("Load", "Loads!C5"), Loads: loads },
    {
      Summary: summary("Cable", "Cables!B4"),
      Loads: loads,
      Cables: schedule("C", 300, [1.7, 2.4]),
    },
  );
  expect(changes).toMatchObject([
    { kind: "entered", sheet: "Summary", row: 1, col: 0 },
    { kind: "entered", sheet: "Summary", row: 1, col: 1 },
  ]);
});

describe("a sheet typed over beside its untouched copy", () => {
  const plan = schedule("P", 100, [0.5]);
  const [current, typed] = [
    { ...plan, C2: 11 },
    { sheet: "Current", row: 1, col: 2 },
  ];
  const entered = ({ changes }: Awaited<ReturnType<typeof books>>) =>
    changes.filter(({ kind }) => kind === "entered");

  it("is told by a name that leads to it", async () => {
    const Summary = { A1: "Total", B1: f("TotalLoss") };
    const result = await books(
      { Summary, Plan: plan },
      { Summary, Current: current, Archive: plan },
      [{ TotalLoss: "Plan!$C$2" }, { TotalLoss: "Current!$C$2" }],
    );
    expect(entered(result)).toMatchObject([typed]);
  });
  it("is told by links on a sheet that was renamed too", async () => {
    const result = await books(
      { Notes: { A1: "Notes" }, Summary: links("Plan"), Plan: plan },
      { Notes: { A1: "Notes" }, Report: links("Current"), Current: current, Archive: plan },
    );
    expect(entered(result)).toMatchObject([typed]);
  });
  it("is told apart from another sheet that was set aside and replaced", async () => {
    const rates = schedule("R", 500, [7, 3, 2, 1.1]);
    const both = (one: string, other: string): Cells => ({
      ...links(one),
      ...Object.fromEntries([2, 3, 4, 5].map((row) => [`C${row}`, f(`${other}!C${row}`)])),
    });
    const result = await books(
      { Summary: both("Plan", "Rates"), Plan: plan, Rates: rates },
      {
        ...{ Summary: both("Current", "Areas"), Current: current, PlanOld: plan },
        ...{ Areas: schedule("Hall", 40, [9, 4, 6, 1.3]), RatesOld: rates },
      },
    );
    expect(result.sheetsRenamed).toHaveLength(2);
    expect(result.sheetsRenamed).toEqual(
      expect.arrayContaining([
        { before: "Plan", after: "Current" },
        { before: "Rates", after: "RatesOld" },
      ]),
    );
    expect(entered(result).filter(({ sheet }) => sheet !== "Summary")).toMatchObject([typed]);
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

describe("results pasted over a year's formulas", () => {
  const letters = "BCDEFGH";
  const year = (at: number, number: number, flow = 10): Cells => {
    const col = letters[at]!;
    const formulas = [2, 3, 4, 5].map((by) => [`${col}${by + 1}`, f(`${col}2*${by}`)]);
    return { [`${col}1`]: number, [`${col}2`]: flow, ...Object.fromEntries(formulas) };
  };
  const years = (from: number, count: number, flow?: (at: number) => number): Cells =>
    Object.assign(
      { A1: "Year", A2: "Flow", A3: "Loss", A4: "Base", A5: "Cost", A6: "Price" },
      ...Array.from({ length: count }, (_, at) => year(at, from + at, flow?.(at))),
    );
  const entered = async (before: Cells, after: Cells) =>
    list(await books({ Estimate: before }, { Estimate: after })).filter((change) =>
      change.startsWith("entered "),
    );

  it.each([1, 2])("are listed in the last year, %i more added after it", async (more) => {
    expect(await entered(years(2022, 5), { ...years(2022, 5 + more), F3: 21, F4: 33 })).toEqual([
      "entered Estimate!F3 =F2*2 20 > 21",
      "entered Estimate!F4 =F2*3 30 > 33",
    ]);
  });
  it("are listed in the first year, one more put in before it", async () => {
    expect(await entered(years(2022, 2), { ...years(2021, 3), C3: 21, C4: 33 })).toEqual([
      "entered Estimate!C3 =B2*2 20 > 21",
      "entered Estimate!C4 =B2*3 30 > 33",
    ]);
  });
  it("are listed when they fill the year and the next one repeats its flow", async () => {
    const flow = (at: number) => 7 + Math.min(at, 3);
    const actuals = { E3: 21, E4: 33, E5: 41, E6: 52 };
    expect(await entered(years(2022, 4, flow), { ...years(2022, 5, flow), ...actuals })).toEqual([
      "entered Estimate!E3 =E2*2 20 > 21",
      "entered Estimate!E4 =E2*3 30 > 33",
      "entered Estimate!E5 =E2*4 40 > 41",
      "entered Estimate!E6 =E2*5 50 > 52",
    ]);
  });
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
