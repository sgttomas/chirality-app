import { matchLines, type Line } from "./align";
import { columnLetters, formulaShape, sameFormula, type SheetMove } from "./references";

/** A cell as the workbook engine reads it. */
export interface BookCell {
  readonly row: number;
  readonly col: number;
  readonly text: string;
  readonly value: string | number | boolean | null;
  /** Without the leading `=`. */
  readonly formula: string | null;
  /** Holds an array formula, or a result that one fills in. */
  readonly array?: boolean;
}
export interface BookName {
  readonly name: string;
  /** The sheet it belongs to; null when the whole workbook uses it. */
  readonly sheet: string | null;
  /** What it stands for, without a leading `=`. */
  readonly refersTo: string;
}
export interface Book {
  readonly sheets: readonly BookSheet[];
  readonly names: readonly BookName[];
}
export interface BookSheet {
  readonly id: string;
  readonly name: string;
  readonly cells: readonly BookCell[];
}

export interface CellState {
  readonly text: string;
  /** As a cell shows it: `=…`, or `{=…}` for an array formula. */
  readonly formula: string | null;
}
export interface NameChange {
  readonly name: string;
  readonly before: string | null;
  readonly after: string | null;
}
/**
 * `entered`: somebody changed what is in the cell. `calculated`: the same formula gives another
 * result. The rest are whole lines or sheets that came or went.
 */
export type ChangeKind =
  | "entered"
  | "calculated"
  | "row-added"
  | "row-removed"
  | "column-added"
  | "column-removed";
export interface CellChange {
  readonly kind: ChangeKind;
  readonly sheet: string;
  /** Where to look now; for a removed line, where it was. */
  readonly row: number;
  readonly col: number;
  /** The words beside the cell that say what it holds, when the row has any. */
  readonly label: string;
  readonly before: CellState | null;
  readonly after: CellState | null;
}
export interface WorkbookChanges {
  readonly changes: readonly CellChange[];
  readonly sheetsAdded: readonly string[];
  readonly sheetsRemoved: readonly string[];
  readonly sheetsRenamed: readonly { readonly before: string; readonly after: string }[];
  readonly names: readonly NameChange[];
}

type Axis = "row" | "col";
const LAST = { row: 1_048_575, col: 16_383 };

const isWords = (cell: BookCell) =>
  cell.formula === null && typeof cell.value === "string" && /\p{L}/u.test(cell.value);

/** Stands a number for each different content, so that lines compare quickly. */
function contents() {
  const ids = new Map<string, number>();
  return (cell: BookCell) => {
    const content =
      cell.formula !== null
        ? `${cell.array ? "a" : "f"}:${formulaShape(cell.formula)}`
        : cell.array
          ? "a"
          : `${typeof cell.value}:${String(cell.value)}`;
    let id = ids.get(content);
    if (id === undefined) ids.set(content, (id = ids.size));
    return id;
  };
}

/** The rows or columns that hold something, in order. */
function lines(sheet: BookSheet, axis: Axis, content: (cell: BookCell) => number): Line[] {
  const held = new Map<number, { holds: number[]; words: number[] }>();
  for (const cell of sheet.cells) {
    const line = held.get(cell[axis]) ?? { holds: [], words: [] };
    const id = content(cell);
    line.holds.push(id);
    if (isWords(cell)) line.words.push(id);
    held.set(cell[axis], line);
  }
  return [...held]
    .sort((a, b) => a[0] - b[0])
    .map(([index, { holds, words }]) => {
      holds.sort((a, b) => a - b);
      words.sort((a, b) => a - b);
      return { index, holds, words, key: holds.join() };
    });
}

type Mapped = {
  readonly before: BookSheet;
  readonly after: BookSheet;
  readonly move: SheetMove;
};

function map(before: BookSheet, after: BookSheet): Mapped {
  const content = contents();
  const axis = (key: Axis) =>
    matchLines(lines(before, key, content), lines(after, key, content), LAST[key]);
  return { before, after, move: { name: after.name, row: axis("row"), col: axis("col") } };
}

/**
 * What somebody typed is compared to the fifteen digits Excel keeps. A result may also carry the
 * noise of adding the same numbers in another order, so it counts as changed from the fourteenth.
 */
function sameValue(before: BookCell, after: BookCell): boolean {
  const [a, b] = [before.value, after.value];
  if (a === b || typeof a !== "number" || typeof b !== "number") return a === b;
  if (before.formula === null && !before.array) return a.toPrecision(15) === b.toPrecision(15);
  if (Number.isInteger(a) && Number.isInteger(b)) return false;
  return Math.abs(a - b) <= 1e-14 * Math.max(Math.abs(a), Math.abs(b));
}

/** A cell's formula as the cell shows it. */
export const formulaText = (cell: Pick<BookCell, "formula" | "array">) =>
  cell.formula === null ? null : cell.array ? `{=${cell.formula}}` : `=${cell.formula}`;

function states(before: BookCell | undefined, after: BookCell | undefined) {
  // Two contents that show the same text need their digits, or quotes round words, to tell apart.
  const alike = before?.text === after?.text && before?.value !== after?.value;
  const state = (cell: BookCell | undefined): CellState | null => {
    if (!cell) return null;
    const text =
      alike && typeof cell.value === "number"
        ? String(cell.value)
        : alike && typeof cell.value === "string"
          ? `"${cell.value}"`
          : cell.text;
    return { text, formula: formulaText(cell) };
  };
  return { before: state(before), after: state(after) };
}

/** The nearest words to a cell's left. */
function labels(sheet: BookSheet) {
  const rows = new Map<number, BookCell[]>();
  for (const cell of sheet.cells)
    if (isWords(cell)) {
      const row = rows.get(cell.row);
      if (row) row.push(cell);
      else rows.set(cell.row, [cell]);
    }
  return (row: number, col: number) =>
    rows
      .get(row)
      ?.findLast((cell) => cell.col < col)
      ?.text.trim()
      .replace(/\s+/g, " ") ?? "";
}

const key = (row: number, col: number) => row * 16384 + col;
const index = (sheet: BookSheet) =>
  new Map(sheet.cells.map((cell) => [key(cell.row, cell.col), cell]));

/** What differs between two versions of a workbook, cell by cell. */
export function compareWorkbooks(before: Book, after: Book): WorkbookChanges {
  const pairs = pairSheets(before.sheets, after.sheets);
  const mapped = pairs.map(([old, now]) => map(old, now));
  const moves = new Map(mapped.map((sheet) => [sheet.before.name.toLowerCase(), sheet.move]));
  const order = new Map(after.sheets.map((sheet, at) => [sheet.name, at]));
  return {
    changes: mapped
      .sort((a, b) => order.get(a.after.name)! - order.get(b.after.name)!)
      .flatMap((sheet) => compareSheet(sheet, moves)),
    sheetsAdded: after.sheets
      .filter((sheet) => !pairs.some(([, now]) => now === sheet))
      .map((sheet) => sheet.name),
    sheetsRemoved: before.sheets
      .filter((sheet) => !pairs.some(([old]) => old === sheet))
      .map((sheet) => sheet.name),
    sheetsRenamed: pairs
      .filter(([old, now]) => old.name !== now.name)
      .map(([old, now]) => ({ before: old.name, after: now.name })),
    names: compareNames(before.names, after.names, moves),
  };
}

function compareNames(
  before: readonly BookName[],
  after: readonly BookName[],
  moves: ReadonlyMap<string, SheetMove>,
): NameChange[] {
  const now = (sheet: string | null) =>
    sheet === null ? null : (moves.get(sheet.toLowerCase())?.name ?? sheet);
  const id = (name: string, sheet: string | null) => `${sheet ?? ""}!${name}`.toLowerCase();
  const show = (name: BookName) => (name.sheet === null ? name.name : `${name.sheet}!${name.name}`);
  const rest = new Map(after.map((name) => [id(name.name, name.sheet), name]));
  const changes: NameChange[] = [];
  for (const old of before) {
    const next = rest.get(id(old.name, now(old.sheet)));
    if (!next) {
      changes.push({ name: show(old), before: old.refersTo, after: null });
      continue;
    }
    rest.delete(id(next.name, next.sheet));
    const home = { before: old.sheet ?? "", after: next.sheet ?? "" };
    if (!sameFormula(old.refersTo, next.refersTo, home, moves))
      changes.push({ name: show(next), before: old.refersTo, after: next.refersTo });
  }
  for (const name of rest.values())
    changes.push({ name: show(name), before: null, after: name.refersTo });
  return changes;
}

function pairSheets(before: readonly BookSheet[], after: readonly BookSheet[]) {
  const pairs: (readonly [BookSheet, BookSheet])[] = [];
  const restBefore = new Set(before);
  const restAfter = new Set(after);
  const take = (old: BookSheet, now: BookSheet | undefined) => {
    if (!now) return;
    pairs.push([old, now]);
    restBefore.delete(old);
    restAfter.delete(now);
  };
  for (const old of before)
    take(
      old,
      [...restAfter].find((sheet) => sheet.name.toLowerCase() === old.name.toLowerCase()),
    );
  if (restBefore.size === 0 || restAfter.size === 0) return pairs;
  // A renamed sheet keeps most of its rows.
  const content = contents();
  const rows = (sheet: BookSheet) => new Set(lines(sheet, "row", content).map((line) => line.key));
  const now = new Map([...restAfter].map((sheet) => [sheet, rows(sheet)]));
  for (const old of [...restBefore]) {
    const held = rows(old);
    if (held.size === 0) continue;
    take(
      old,
      [...restAfter].find((sheet) => {
        const kept = now.get(sheet)!;
        const shared = [...held].filter((row) => kept.has(row)).length;
        return shared * 2 > Math.max(held.size, kept.size);
      }),
    );
  }
  return pairs;
}

function compareSheet(sheet: Mapped, moves: ReadonlyMap<string, SheetMove>): CellChange[] {
  const { before, after, move } = sheet;
  const home = { before: before.name, after: after.name };
  const now = index(after);
  const label = labels(after);
  const seen = new Set<number>();
  const changes: CellChange[] = [];
  const change = (
    kind: ChangeKind,
    row: number,
    col: number,
    words: string,
    states: { readonly before: CellState | null; readonly after: CellState | null },
  ) => changes.push({ kind, sheet: after.name, row, col, label: words, ...states });
  for (const cell of before.cells) {
    const row = move.row.pairs.get(cell.row);
    const col = move.col.pairs.get(cell.col);
    if (row === undefined || col === undefined) continue;
    seen.add(key(row, col));
    const next = now.get(key(row, col));
    const calculates = cell.formula !== null || cell.array === true;
    const sameContent =
      next !== undefined &&
      (cell.array ?? false) === (next.array ?? false) &&
      (cell.formula === null || next.formula === null
        ? cell.formula === next.formula
        : sameFormula(cell.formula, next.formula, home, moves));
    if (sameContent && sameValue(cell, next)) continue;
    change(
      sameContent && calculates ? "calculated" : "entered",
      row,
      col,
      label(row, col),
      states(cell, next),
    );
  }
  const addedRows = new Set(move.row.added);
  const addedCols = new Set(move.col.added);
  for (const cell of after.cells) {
    if (seen.has(key(cell.row, cell.col)) || addedRows.has(cell.row) || addedCols.has(cell.col))
      continue;
    change("entered", cell.row, cell.col, label(cell.row, cell.col), states(undefined, cell));
  }
  const whole = (from: BookSheet, axis: Axis, which: readonly number[]) => {
    const texts = new Map<number, string[]>(which.map((line) => [line, []]));
    for (const cell of from.cells)
      texts.get(cell[axis])?.push(cell.text || (formulaText(cell) ?? ""));
    return [...texts].map(
      ([line, text]) => [line, { text: text.join(", "), formula: null }] as const,
    );
  };
  for (const [row, state] of whole(after, "row", move.row.added))
    change("row-added", row, 0, "", { before: null, after: state });
  for (const [row, state] of whole(before, "row", move.row.removed))
    change("row-removed", row, 0, "", { before: state, after: null });
  for (const [col, state] of whole(after, "col", move.col.added))
    change("column-added", 0, col, "", { before: null, after: state });
  for (const [col, state] of whole(before, "col", move.col.removed))
    change("column-removed", 0, col, "", { before: state, after: null });
  return changes.sort((a, b) => a.row - b.row || a.col - b.col);
}

/** The cell a change is found at. */
export function changeAddress(change: CellChange): string {
  return `${columnLetters(change.col)}${change.row + 1}`;
}
