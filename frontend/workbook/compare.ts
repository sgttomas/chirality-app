import { eachDifference, isWords, type SheetPair } from "./differences";
import { ENOUGH, readWorkbook } from "./reading";
import { carry, columnLetters, refixed, spell, type Reading } from "./references";
import { pairNames, pairSheets, type Pairing } from "./sheets";

/** A cell as the workbook engine reads it. */
export interface BookCell {
  readonly row: number;
  readonly col: number;
  readonly text: string;
  readonly value: string | number | boolean | null;
  /** The value is an error, not words that read like one. */
  readonly error?: boolean;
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
  /** It reads differently because the cells it names moved. */
  readonly moved?: boolean;
}
/**
 * `entered`: somebody changed what is in the cell. `calculated`: the same formula gives another
 * result. `moved`: it gives the same one, and reads differently because the cells it names moved.
 * The rest are whole lines that came or went.
 */
export type ChangeKind =
  | "entered"
  | "calculated"
  | "moved"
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
  /** For a run of blank lines, the last of them. */
  readonly through?: number;
  /** The words beside the cell that say what it holds, when the row has any. */
  readonly label: string;
  readonly before: CellState | null;
  readonly after: CellState | null;
  /** Its references read differently because the cells they name moved. */
  readonly moved?: boolean;
}
export interface WorkbookChanges {
  readonly changes: readonly CellChange[];
  readonly sheetsAdded: readonly string[];
  readonly sheetsRemoved: readonly string[];
  readonly sheetsRenamed: readonly { readonly before: string; readonly after: string }[];
  readonly names: readonly NameChange[];
}

/** A cell's formula as the cell shows it. */
export const formulaText = (cell: Pick<BookCell, "formula" | "array">) =>
  cell.formula === null ? null : cell.array ? `{=${cell.formula}}` : `=${cell.formula}`;

function states(before: BookCell | undefined, after: BookCell | undefined) {
  // Two contents that show the same text need their digits, or quotes round words, to tell apart.
  const alike =
    before?.text === after?.text &&
    (before?.value !== after?.value || before?.error !== after?.error);
  const state = (cell: BookCell | undefined): CellState | null => {
    if (!cell) return null;
    const text =
      alike && typeof cell.value === "number"
        ? String(cell.value)
        : alike && typeof cell.value === "string" && !cell.error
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

const showName = (name: BookName) =>
  name.sheet === null ? name.name : `${name.sheet}!${name.name}`;

/** What differs between two versions of a workbook, cell by cell. */
export function compareWorkbooks(before: Book, after: Book): WorkbookChanges {
  const account = (pairs: readonly SheetPair[], enough?: number) => {
    const sheetsRemoved = before.sheets
      .filter((sheet) => !pairs.some(([old]) => old === sheet))
      .map((sheet) => sheet.name);
    const names = pairNames(before.names, after.names, pairs);
    const removed = new Set(sheetsRemoved.map((name) => name.toLowerCase()));
    return {
      sheetsRemoved,
      names,
      ...readWorkbook({ pairs, names: names.pairs, removed }, enough),
    };
  };
  // Every way asked about is read in full, so they share what one may take.
  const pairs = pairSheets(before, after, ([one, other], disputes) => {
    const cost = (way: Pairing) => way.cost + account(way.pairs, ENOUGH / (2 * disputes + 1)).cost;
    return cost(other) < cost(one) ? other : one;
  });
  const { sheetsRemoved, names, reading } = account(pairs);
  const order = new Map(after.sheets.map((sheet, at) => [sheet, at]));
  return {
    changes: [...pairs]
      .sort((a, b) => order.get(a[1])! - order.get(b[1])!)
      .flatMap((pair) => compareSheet(pair, reading)),
    sheetsAdded: after.sheets
      .filter((sheet) => !pairs.some(([, now]) => now === sheet))
      .map((sheet) => sheet.name),
    sheetsRemoved,
    sheetsRenamed: pairs
      .filter(([old, now]) => old.name !== now.name)
      .map(([old, now]) => ({ before: old.name, after: now.name })),
    names: [
      ...names.pairs.flatMap(([old, now]) => {
        const next = spell(now.refersTo, now.sheet ?? "");
        const moved =
          carry(old.refersTo, old.sheet ?? "", reading) === next &&
          !refixed(old.refersTo, now.refersTo);
        if (moved && spell(old.refersTo, old.sheet ?? "") === next) return [];
        const change = { name: showName(now), before: old.refersTo, after: now.refersTo };
        return moved ? { ...change, moved } : change;
      }),
      ...names.removed.map((name) => ({
        name: showName(name),
        before: name.refersTo,
        after: null,
      })),
      ...names.added.map((name) => ({ name: showName(name), before: null, after: name.refersTo })),
    ],
  };
}

function compareSheet(pair: SheetPair, reading: Reading): CellChange[] {
  const [before, after] = pair;
  const move = reading.sheets.get(before.name.toLowerCase())!;
  const label = labels(after);
  const changes: CellChange[] = [];
  const change = (
    kind: ChangeKind,
    row: number,
    col: number,
    words: string,
    states: Pick<CellChange, "before" | "after" | "moved">,
  ) => changes.push({ kind, sheet: after.name, row, col, label: words, ...states });
  eachDifference(pair, reading, (kind, row, col, old, now, moved) =>
    change(kind, row, col, label(row, col), { ...states(old, now), ...(moved ? { moved } : {}) }),
  );
  const whole = (from: BookSheet, axis: "row" | "col", which: readonly number[]) => {
    const texts = new Map<number, string[]>(which.map((line) => [line, []]));
    for (const cell of from.cells)
      texts.get(cell[axis])?.push(cell.text || (formulaText(cell) ?? ""));
    return [...texts].map(
      ([line, text]) => [line, { text: text.join(", "), formula: null }] as const,
    );
  };
  const nothing: CellState = { text: "", formula: null };
  for (const [kind, axis, runs] of [
    ["row-added", "row", move.row.blank.added],
    ["row-removed", "row", move.row.blank.removed],
    ["column-added", "col", move.col.blank.added],
    ["column-removed", "col", move.col.blank.removed],
  ] as const)
    for (const [first, through] of runs) {
      const states = kind.endsWith("-added")
        ? { before: null, after: nothing }
        : { before: nothing, after: null };
      const at = { row: 0, col: 0, [axis]: first };
      changes.push({ kind, sheet: after.name, ...at, through, label: "", ...states });
    }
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
