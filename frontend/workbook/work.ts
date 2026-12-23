import type { BookCell } from "./compare";
import { eachDifference, isWords, keyed, type SheetPair } from "./differences";
import { RENAMING } from "./pair";
import { offsets, redirected, type Reading } from "./references";
import type { NamePair } from "./sheets";

// Measures what somebody would have had to do for an account of two versions to be true.

export interface Work {
  /** Lines deleted or inserted, and cells typed. A column is emptied in one go. */
  readonly cost: number;
  /** What the list of changes would show. */
  readonly entries: number;
  /** The lines among it. */
  readonly moves: number;
  /** Edited formulas that differ only in what they refer to, which another account may explain. */
  readonly open: number;
}

/** One change filled across many cells takes no more than three made one by one. */
const FILLED = 3;

const lostIn = (cell: BookCell) => (cell.formula?.split("#REF!").length ?? 1) - 1;

export function measure(
  pairs: readonly SheetPair[],
  names: readonly NamePair[],
  reading: Reading,
): Work {
  let cost = 0;
  let entries = 0;
  let moves = 0;
  let open = 0;
  const emptied = new Set<string>();
  const filled = new Map<string, number>();
  const fill = (change: string) => filled.set(change, (filled.get(change) ?? 0) + 1);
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
        cost += old && isWords(old) && isWords(now) ? RENAMING : 1;
        return;
      }
      const written = offsets(now.formula, after.name, now);
      if (!old || old.formula === null) {
        fill(`${after.name}!${written}`);
        return;
      }
      const shift = redirected(old.formula, now.formula, home, reading);
      if (shift !== null) open += 1;
      // Nobody types a lost reference, so an account that leaves one unexplained is a poor one.
      if (lostIn(now) > lostIn(old)) cost += RENAMING;
      // The same reference redirected is one change, in however many sheets it is made.
      else fill(shift ?? `${after.name}!${offsets(old.formula, before.name, old)}>${written}`);
    });
    cost += newLines(after, move.row.added, move.col.added);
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
  return { cost: cost + emptied.size + moves, entries: entries + moves, moves, open };
}

/** What was typed in new lines. Formulas copied from the line beside, or along one, count once. */
function newLines(sheet: SheetPair[1], rows: readonly number[], cols: readonly number[]): number {
  if (rows.length === 0 && cols.length === 0) return 0;
  const at = keyed(sheet);
  const [newRows, newCols] = [new Set(rows), new Set(cols)];
  const written = (cell: BookCell | undefined) =>
    typeof cell?.formula === "string" ? offsets(cell.formula, sheet.name, cell) : null;
  let typed = 0;
  const copied = new Set<string>();
  for (const cell of sheet.cells) {
    const row = newRows.has(cell.row);
    if (!row && !newCols.has(cell.col)) continue;
    const form = written(cell);
    const beside = [
      at(cell.row - 1, cell.col),
      at(cell.row + 1, cell.col),
      at(cell.row, cell.col - 1),
      at(cell.row, cell.col + 1),
    ];
    if (form !== null && beside.some((other) => written(other) === form))
      copied.add(row ? `row${cell.row}` : `col${cell.col}`);
    else typed += 1;
  }
  return typed + copied.size;
}
