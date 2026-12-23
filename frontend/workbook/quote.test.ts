import { expect, it } from "vite-plus/test";
import type { CellChange, WorkbookChanges } from "./compare";
import { quoteCells, quoteChanges } from "./quote";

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
    Entered       'Load list'!B3  Rate   two lines  one
    Recalculated  'Load list'!B1  Rate   2          4

    Sheet added: Notes
    Name changed: Margin was 0.1, is 0.2"
  `);
});

it("refuses what would not fit instead of cutting it", () => {
  const many = Array.from({ length: 2_000 }, (_, row) => entry(row, "before", "after"));
  expect(quoteChanges({ ...nothing, changes: many })).toBeNull();
  const cells = many.map(({ row }) => ({ row, col: 0, text: "some words", formula: "=A1+B1" }));
  expect(quoteCells(cells, new Map())).toBeNull();
  expect(quoteCells(cells.slice(0, 2), new Map())).toContain("A2    some words  =A1+B1");
});
