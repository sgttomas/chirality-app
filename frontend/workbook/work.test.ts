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
