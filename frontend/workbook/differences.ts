import type { BookCell, BookSheet } from "./compare";
import { carry, refixed, spell, type Reading } from "./references";

export type SheetPair = readonly [before: BookSheet, after: BookSheet];

export const isWords = (cell: BookCell) =>
  cell.formula === null &&
  !cell.error &&
  typeof cell.value === "string" &&
  /\p{L}/u.test(cell.value);

const key = (row: number, col: number) => row * 16384 + col;

const places = new WeakMap<BookSheet, ReadonlyMap<number, BookCell>>();
/** Finds a sheet's cells by their place. */
export function keyed(sheet: BookSheet) {
  const at =
    places.get(sheet) ?? new Map(sheet.cells.map((cell) => [key(cell.row, cell.col), cell]));
  places.set(sheet, at);
  return (row: number, col: number) => at.get(key(row, col));
}

/**
 * What somebody typed is compared to the fifteen digits Excel keeps. A result may also carry the
 * noise of adding the same numbers in another order, so it counts as changed from the fourteenth.
 */
function sameValue(before: BookCell, after: BookCell): boolean {
  const [a, b] = [before.value, after.value];
  if ((before.error ?? false) !== (after.error ?? false)) return false;
  if (a === b || typeof a !== "number" || typeof b !== "number") return a === b;
  if (before.formula === null && !before.array) return a.toPrecision(15) === b.toPrecision(15);
  if (Number.isInteger(a) && Number.isInteger(b)) return false;
  return Math.abs(a - b) <= 1e-14 * Math.max(Math.abs(a), Math.abs(b));
}

/** A formula as it names cells outside its own row and column, and which of those it fixes. */
const elsewhere = ({ formula, row, col }: BookCell) =>
  `${spell(formula!, "", { row, col })} ${formula!.replace(/[^$:]/g, "")}`;

/** Every cell of a sheet that differs, but for those of whole lines that came or went. */
export function eachDifference(
  [before, after]: SheetPair,
  reading: Reading,
  note: (
    kind: "entered" | "calculated" | "moved",
    row: number,
    col: number,
    old: BookCell | undefined,
    now: BookCell | undefined,
    /** Its references read differently, though the lines they name account for that. */
    moved: boolean,
  ) => void,
) {
  const move = reading.sheets.get(before.name.toLowerCase())!;
  const at = keyed(after);
  const seen = new Set<number>();
  for (const cell of before.cells) {
    const row = move.row.pairs.get(cell.row);
    const col = move.col.pairs.get(cell.col);
    if (row === undefined || col === undefined) continue;
    seen.add(key(row, col));
    const next = at(row, col);
    const same =
      next !== undefined &&
      (cell.array ?? false) === (next.array ?? false) &&
      (cell.formula === null || next.formula === null
        ? cell.formula === next.formula
        : carry(cell.formula, before.name, reading) === spell(next.formula, after.name) &&
          !refixed(cell.formula, next.formula));
    if (!same) {
      note("entered", row, col, cell, next, false);
      continue;
    }
    const moved = cell.formula !== null && elsewhere(cell) !== elsewhere(next);
    const calculates = cell.formula !== null || cell.array === true;
    if (!sameValue(cell, next))
      note(calculates ? "calculated" : "entered", row, col, cell, next, moved);
    else if (moved) note("moved", row, col, cell, next, moved);
  }
  const added = { row: new Set(move.row.added), col: new Set(move.col.added) };
  for (const cell of after.cells)
    if (!seen.has(key(cell.row, cell.col)) && !added.row.has(cell.row) && !added.col.has(cell.col))
      note("entered", cell.row, cell.col, undefined, cell, false);
}
