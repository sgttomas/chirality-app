import { expect, it } from "vite-plus/test";
import type { CellChange, WorkbookChanges } from "./compare";
import { changeText, quoteCells, quoteChanges } from "./quote";

const nothing: WorkbookChanges = {
  changes: [],
  sheetsAdded: [],
  sheetsRemoved: [],
  sheetsRenamed: [],
  names: [],
};
const entry = (row: number, before: string, after: string): CellChange => ({
  kind: "entered",
  sheet: "Load list",
  row,
  col: 1,
  label: "Rate",
  before: { text: before, formula: null },
  after: { text: after, formula: null },
});

it("puts entries first and keeps the spaces that were changed", () => {
  const calculated: CellChange = { ...entry(0, "2", "4"), kind: "calculated" };
  expect(
    quoteChanges({
      ...nothing,
      changes: [calculated, entry(1, "a  b", "a b"), entry(2, "two\nlines", "one")],
      sheetsAdded: ["Notes"],
      names: [{ name: "Margin", before: "0.1", after: "0.2" }],
    }),
  ).toMatchInlineSnapshot(`
    "Change        Cell            Label  Before     After
    Entered       'Load list'!B2  Rate   a  b       a b
    Entered       'Load list'!B3  Rate   two↵lines  one
    Recalculated  'Load list'!B1  Rate   2          4

    Sheet added: Notes
    Name changed: Margin was 0.1, is 0.2"
  `);
});

it("refuses what would not fit instead of cutting it", () => {
  const many = Array.from({ length: 2_000 }, (_, row) => entry(row, "before", "after"));
  expect(quoteChanges({ ...nothing, changes: many })).toBeNull();
  const cells = many.map(({ row }) => ({ row, col: 0, text: "some words", formula: "=A1+B1" }));
  expect(quoteCells(cells)).toBeNull();
  expect(quoteCells(cells.slice(0, 2))).toContain("A2    some words  =A1+B1");
  const all = Array.from({ length: 150_000 }, (_, at) => cells[at % 2_000]!);
  expect(quoteCells(all)).toBeNull();
});

it("shows a line break inside a formula, where it can change what the formula means", () => {
  const cell = { row: 0, col: 1, text: "0", formula: '=IF(A1="A\nB",1,0)' };
  expect(quoteCells([cell])).toContain('=IF(A1="A↵B",1,0)');
});

it("counts formulas that only follow moved cells when they would not fit", () => {
  const moved = Array.from({ length: 2_000 }, (_, row): CellChange => {
    const state = (at: number) => ({ text: "5", formula: `=Loads!B${at}` });
    return { ...entry(row, "", ""), kind: "moved", before: state(row + 1), after: state(row + 2) };
  });
  const names = [
    { name: "Rate", before: "Basis!$B$4", after: "Basis!$B$5" },
    { name: "Flow", before: "Basis!$B$8", after: "Basis!$B$9", moved: true },
  ];
  const quote = quoteChanges({ ...nothing, changes: [...moved, entry(1, "90", "155")], names });
  expect(quote).toContain("Entered  'Load list'!B2  Rate   90      155");
  expect(quote).toContain("References moved, same result: 2001");
  expect(quote).toContain("Name changed: Rate was Basis!$B$4, is Basis!$B$5");
  expect(quoteChanges({ ...nothing, names })).toContain("Name moved: Flow was Basis!$B$8");
});

it("shows the results of a formula that stayed the same while its cells moved away", () => {
  const formula = "=Summary!B6";
  const change: CellChange = {
    ...entry(0, "", ""),
    before: { text: "71.5", formula },
    after: { text: "69.5", formula },
  };
  expect(changeText(change)).toEqual({
    before: "71.5 (=Summary!B6)",
    after: "69.5 (=Summary!B6)",
  });
});
