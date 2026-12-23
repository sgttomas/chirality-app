import { claimKey, matchLines, type Claims, type Line } from "./align";
import {
  carry,
  columnLetters,
  compareTargets,
  formulaShape,
  spell,
  type Reading,
  type SheetMove,
} from "./references";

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

/** Stands numbers for what a cell holds, the same ones for equal contents. */
type Contents = (cell: BookCell) => readonly number[];

function numbering() {
  const ids = new Map<string, number>();
  return (content: string) => {
    let id = ids.get(content);
    if (id === undefined) ids.set(content, (id = ids.size));
    return id;
  };
}

/**
 * A formula counts half for its shape and, once a reading says where its references went, half for
 * what it points to. Rows of links to other rows are told apart by nothing else.
 */
const contents =
  (number: (content: string) => number, full?: (formula: string) => string): Contents =>
  (cell) => {
    if (cell.formula === null) {
      const id = number(cell.array ? "a" : `${typeof cell.value}:${String(cell.value)}`);
      return full ? [id, id] : [id];
    }
    const kind = cell.array ? "a" : "f";
    const shape = number(`${kind}:${formulaShape(cell.formula)}`);
    return full ? [shape, number(`${kind}=${full(cell.formula)}`)] : [shape];
  };

/** The rows or columns that hold something, in order. */
function lines(sheet: BookSheet, axis: Axis, content: Contents): Line[] {
  const held = new Map<number, { holds: number[]; words: number[] }>();
  for (const cell of sheet.cells) {
    const line = held.get(cell[axis]) ?? { holds: [], words: [] };
    const ids = content(cell);
    line.holds.push(...ids);
    if (isWords(cell)) line.words.push(ids[0]!);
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

type SheetPair = readonly [before: BookSheet, after: BookSheet];

/** One reading of the workbook, and what it would take to be true. */
interface Judged {
  readonly reading: Reading;
  /** Lines that came or went. */
  readonly moves: number;
  /** Cells somebody edited. */
  readonly edits: number;
  /** Formulas among them. */
  readonly formulas: number;
  /** Where the formulas say that lines went. */
  readonly claims: ReadonlyMap<string, Readonly<Record<Axis, Claims>>>;
}

const NO_CLAIMS: Claims = new Map();

function match(
  pairs: readonly SheetPair[],
  removed: ReadonlySet<string>,
  late: boolean,
  last?: Judged,
): Reading {
  const sheets = new Map(
    pairs.map(([before, after]): [string, SheetMove] => {
      const number = numbering();
      const old = contents(number, last && ((f) => carry(f, before.name, last.reading)));
      const now = contents(number, last && ((f) => spell(f, after.name)));
      const name = before.name.toLowerCase();
      const axis = (key: Axis) =>
        matchLines(
          lines(before, key, old),
          lines(after, key, now),
          LAST[key],
          late,
          last?.claims.get(name)?.[key] ?? NO_CLAIMS,
        );
      return [name, { name: after.name, row: axis("row"), col: axis("col") }];
    }),
  );
  return { sheets, removed };
}

function judge(pairs: readonly SheetPair[], names: readonly NamePair[], reading: Reading): Judged {
  const claims = new Map<string, Record<Axis, Claims>>();
  const claim = (
    before: string,
    after: string,
    home: { readonly before: string; readonly after: string },
  ) =>
    compareTargets(before, after, home, reading, (sheet, axis, line, role, now) => {
      const held = claims.get(sheet) ?? { row: new Map(), col: new Map() };
      claims.set(sheet, held);
      const key = claimKey(line, role);
      const places = held[axis].get(key) ?? new Map<number | null, number>();
      held[axis].set(key, places.set(now, (places.get(now) ?? 0) + 1));
    });
  let moves = 0;
  let edits = 0;
  let formulas = 0;
  for (const pair of pairs) {
    const move = reading.sheets.get(pair[0].name.toLowerCase())!;
    moves += move.row.moves + move.col.moves;
    const home = { before: pair[0].name, after: pair[1].name };
    eachDifference(pair, reading, (kind, _row, _col, old, now) => {
      if (kind !== "entered") return;
      edits += 1;
      if (typeof old?.formula === "string" && typeof now?.formula === "string") formulas += 1;
    });
    const at = index(pair[1]);
    for (const cell of pair[0].cells) {
      if (cell.formula === null) continue;
      const row = move.row.pairs.get(cell.row);
      const col = move.col.pairs.get(cell.col);
      const next = row === undefined || col === undefined ? undefined : at.get(key(row, col));
      if (typeof next?.formula === "string") claim(cell.formula, next.formula, home);
    }
  }
  for (const [old, now] of names)
    claim(old.refersTo, now.refersTo, { before: old.sheet ?? "", after: now.sheet ?? "" });
  return { reading, moves, edits, formulas, claims };
}

const samePairs = (a: Reading, b: Reading) =>
  [...a.sheets].every(([name, move]) =>
    (["row", "col"] as const).every((axis) => {
      const other = b.sheets.get(name)![axis].pairs;
      return [...move[axis].pairs].every(([line, now]) => other.get(line) === now);
    }),
  );

const PASSES = 6;

/**
 * Finds one account of where every line went that fits the whole workbook. Equal lines, and rows
 * that only link elsewhere, can be matched in several ways; the formulas that point to them say
 * which is right. The simplest account wins: the fewest lines moved, then the fewest edits.
 */
function readWorkbook(
  pairs: readonly SheetPair[],
  names: readonly NamePair[],
  removed: ReadonlySet<string>,
): Reading {
  const simpler = (a: Judged, b: Judged) =>
    a.moves < b.moves || (a.moves === b.moves && a.edits < b.edits);
  let best: Judged | undefined;
  let early: Reading | undefined;
  for (const late of [false, true]) {
    const reading = match(pairs, removed, late);
    // Without equal lines there is only one way to pair them.
    if (early && samePairs(early, reading)) break;
    early = reading;
    let last = judge(pairs, names, reading);
    if (!best || simpler(last, best)) best = last;
    // Each pass can settle the sheets that link to those the pass before it settled.
    for (let pass = 0; pass < PASSES && last.formulas > 0; pass += 1) {
      const next = judge(pairs, names, match(pairs, removed, late, last));
      if (simpler(next, best)) best = next;
      const settled = pass > 0 && samePairs(next.reading, last.reading);
      last = next;
      if (settled) break;
    }
    if (best.formulas === 0) break;
  }
  return best!.reading;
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
  const sheetsRemoved = before.sheets
    .filter((sheet) => !pairs.some(([old]) => old === sheet))
    .map((sheet) => sheet.name);
  const names = pairNames(before.names, after.names, pairs);
  const removed = new Set(sheetsRemoved.map((name) => name.toLowerCase()));
  const reading = readWorkbook(pairs, names.pairs, removed);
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
      ...names.pairs
        .filter(
          ([old, now]) =>
            carry(old.refersTo, old.sheet ?? "", reading) !== spell(now.refersTo, now.sheet ?? ""),
        )
        .map(([old, now]) => ({
          name: showName(now),
          before: old.refersTo,
          after: now.refersTo,
        })),
      ...names.removed.map((name) => ({
        name: showName(name),
        before: name.refersTo,
        after: null,
      })),
      ...names.added.map((name) => ({ name: showName(name), before: null, after: name.refersTo })),
    ],
  };
}

type NamePair = readonly [before: BookName, after: BookName];
const showName = (name: BookName) =>
  name.sheet === null ? name.name : `${name.sheet}!${name.name}`;

function pairNames(
  before: readonly BookName[],
  after: readonly BookName[],
  sheets: readonly SheetPair[],
) {
  const now = new Map(sheets.map(([old, next]) => [old.name, next.name]));
  const id = (name: string, sheet: string | null) => `${sheet ?? ""}!${name}`.toLowerCase();
  const added = new Map(after.map((name) => [id(name.name, name.sheet), name]));
  const pairs: NamePair[] = [];
  const removed: BookName[] = [];
  for (const old of before) {
    const at = id(old.name, old.sheet === null ? null : (now.get(old.sheet) ?? old.sheet));
    const next = added.get(at);
    if (next) pairs.push([old, next]);
    else removed.push(old);
    added.delete(at);
  }
  return { pairs, removed, added: [...added.values()] };
}

function pairSheets(before: readonly BookSheet[], after: readonly BookSheet[]): SheetPair[] {
  const pairs: SheetPair[] = [];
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
  const content = contents(numbering());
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

/** Every cell of a sheet that differs, but for those of whole lines that came or went. */
function eachDifference(
  [before, after]: SheetPair,
  reading: Reading,
  note: (
    kind: "entered" | "calculated",
    row: number,
    col: number,
    old: BookCell | undefined,
    now: BookCell | undefined,
  ) => void,
) {
  const move = reading.sheets.get(before.name.toLowerCase())!;
  const at = index(after);
  const seen = new Set<number>();
  for (const cell of before.cells) {
    const row = move.row.pairs.get(cell.row);
    const col = move.col.pairs.get(cell.col);
    if (row === undefined || col === undefined) continue;
    seen.add(key(row, col));
    const next = at.get(key(row, col));
    const same =
      next !== undefined &&
      (cell.array ?? false) === (next.array ?? false) &&
      (cell.formula === null || next.formula === null
        ? cell.formula === next.formula
        : carry(cell.formula, before.name, reading) === spell(next.formula, after.name));
    if (same && sameValue(cell, next)) continue;
    const calculates = cell.formula !== null || cell.array === true;
    note(same && calculates ? "calculated" : "entered", row, col, cell, next);
  }
  const addedRows = new Set(move.row.added);
  const addedCols = new Set(move.col.added);
  for (const cell of after.cells)
    if (!seen.has(key(cell.row, cell.col)) && !addedRows.has(cell.row) && !addedCols.has(cell.col))
      note("entered", cell.row, cell.col, undefined, cell);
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
    states: { readonly before: CellState | null; readonly after: CellState | null },
  ) => changes.push({ kind, sheet: after.name, row, col, label: words, ...states });
  eachDifference(pair, reading, (kind, row, col, old, now) =>
    change(kind, row, col, label(row, col), states(old, now)),
  );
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
