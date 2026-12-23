import type { BookCell, BookSheet } from "./compare";
import { eachDifference, isWords, keyed, type SheetPair } from "./differences";
import { RENAMING } from "./pair";
import { offsets, redirected, type Reading, type SheetMove } from "./references";
import type { NamePair } from "./sheets";

// Measures what somebody would have had to do for an account of two versions to be true.

export interface Work {
  /** Lines deleted or inserted, and cells typed. A column is emptied in one go. */
  readonly cost: number;
  /** The cells typed one by one, in lines that were there and in new ones. */
  readonly touched: number;
  /** What the list of changes would show. */
  readonly entries: number;
  /** The lines among it. */
  readonly moves: number;
  /** Edited formulas that differ only in what they refer to, which another account may explain. */
  readonly open: number;
}

/** One change filled across many cells takes no more than three made one by one. */
export const FILLED = 3;

const BESIDE = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

const lostIn = (cell: BookCell) => (cell.formula?.split("#REF!").length ?? 1) - 1;

export function measure(
  pairs: readonly SheetPair[],
  names: readonly NamePair[],
  reading: Reading,
): Work {
  let cost = 0;
  let entries = 0;
  let touched = 0;
  let moves = 0;
  let open = 0;
  const emptied = new Set<string>();
  const filled = new Map<string, number>();
  const fill = (change: string, each = 1) => filled.set(change, (filled.get(change) ?? 0) + each);
  for (const pair of pairs) {
    const [before, after] = pair;
    const home = { before: before.name, after: after.name };
    const move = reading.sheets.get(before.name.toLowerCase())!;
    moves += move.row.moves + move.col.moves;
    eachDifference(pair, reading, (kind, _row, _col, old, now) => {
      if (kind !== "entered") return;
      entries += 1;
      if (now === undefined) {
        emptied.add(`${after.name}!${old!.col}`);
        return;
      }
      if (now.formula === null) {
        // Words name a line, so changing them says more than changing a number.
        const each = old && isWords(old) && isWords(now) ? RENAMING : 1;
        fill(typed(after, now, each), each);
        return;
      }
      const form = written(after, now);
      if (!old || old.formula === null) {
        fill(`${after.name}!${form}`);
        return;
      }
      const shift = redirected(old.formula, now.formula, home, reading);
      if (shift !== null) open += 1;
      // Nobody types a lost reference, so an account that leaves one unexplained is a poor one.
      if (lostIn(now) > lostIn(old)) cost += RENAMING;
      // The same reference redirected is one change, in however many sheets it is made.
      else fill(shift ?? `${after.name}!${written(before, old)}>${form}`);
    });
    const alone = newLines(pair, move, (cell) => {
      touched += 1;
      fill(typed(after, cell, 1));
    });
    cost += alone.cost;
    touched += alone.typed;
  }
  for (const [old, now] of names) {
    const home = { before: old.sheet ?? "", after: now.sheet ?? "" };
    const shift = redirected(old.refersTo, now.refersTo, home, reading);
    if (shift === "") continue;
    entries += 1;
    if (shift === null) cost += 1;
    else {
      open += 1;
      fill(shift);
    }
  }
  for (const count of filled.values()) cost += Math.min(count, FILLED);
  return {
    cost: cost + emptied.size + moves,
    touched: touched + entries,
    entries: entries + moves,
    moves,
    open,
  };
}

/** A value as it is filled across cells of a sheet, by what each of them counts. */
const typed = (sheet: BookSheet, cell: BookCell, each: number) =>
  `${sheet.name}!${each} ${typeof cell.value} ${cell.value}`;

/** A formula as copying it keeps it. */
const written = (sheet: BookSheet, cell: BookCell | undefined) =>
  typeof cell?.formula === "string" ? offsets(cell.formula, sheet.name, cell) : null;

/**
 * What was put in new lines. Formulas copied from the line beside, or along one, count once,
 * whether or not the one they were copied from is still there. The values are given to `value`.
 */
function newLines(
  [before, after]: SheetPair,
  move: SheetMove,
  value: (cell: BookCell) => void,
): { readonly cost: number; readonly typed: number } {
  const [rows, cols] = [new Set(move.row.added), new Set(move.col.added)];
  if (rows.size === 0 && cols.size === 0) return { cost: 0, typed: 0 };
  const [then, now] = [keyed(before), keyed(after)];
  const was = [move.row, move.col].map(({ pairs }) => new Map([...pairs].map(([a, b]) => [b, a])));
  let alone = 0;
  const copied = new Set<string>();
  for (const cell of after.cells) {
    const row = rows.has(cell.row);
    if (!row && !cols.has(cell.col)) continue;
    const form = written(after, cell);
    const beside = ([down, right]: readonly [number, number]) => {
      const [r, c] = [cell.row + down, cell.col + right];
      const old = then(was[0]!.get(r) ?? -1, was[1]!.get(c) ?? -1);
      return written(after, now(r, c)) === form || written(before, old) === form;
    };
    if (form === null) value(cell);
    else if (BESIDE.some(beside)) copied.add(row ? `row${cell.row}` : `col${cell.col}`);
    else alone += 1;
  }
  return { cost: alone + copied.size, typed: alone };
}
