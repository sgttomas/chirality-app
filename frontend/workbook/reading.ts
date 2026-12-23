import { claimKey, matchLines, type Claims, type Line } from "./align";
import type { BookCell, BookSheet } from "./compare";
import { eachDifference, isWords, keyed, type SheetPair } from "./differences";
import {
  carry,
  compareTargets,
  formulaShape,
  spell,
  type Reading,
  type SheetMove,
  type View,
} from "./references";
import type { NamePair } from "./sheets";

// Finds where every row and column of a workbook went between two versions.

type Axis = "row" | "col";
const AXES = ["row", "col"] as const;
const LAST = { row: 1_048_575, col: 16_383 };

/** Stands numbers for what a cell holds, the same ones for equal contents. */
type Contents = (cell: BookCell, axis: Axis) => readonly number[];

function numbering() {
  const ids = new Map<string, number>();
  return (content: string) => {
    let id = ids.get(content);
    if (id === undefined) ids.set(content, (id = ids.size));
    return id;
  };
}
const kindOf = (cell: BookCell) => (cell.array ? "a" : "f");

/** A formula counts for its shape, and for each way the caller has of writing it out. */
const contents =
  (
    number: (content: string) => number,
    ...ways: readonly ((formula: string, cell: BookCell, axis: Axis) => string)[]
  ): Contents =>
  (cell, axis) => {
    if (cell.formula === null) {
      const id = number(cell.array ? "a" : `${typeof cell.value}:${String(cell.value)}`);
      return [id, ...ways.map(() => id)];
    }
    const kind = kindOf(cell);
    return [
      number(`${kind}:${formulaShape(cell.formula)}`),
      ...ways.map((way, at) => number(`${kind}${at}=${way(cell.formula!, cell, axis)}`)),
    ];
  };

/** The rows or columns that hold something, in order. */
function lines(sheet: BookSheet, axis: Axis, content: Contents): Line[] {
  const held = new Map<number, { holds: number[]; words: number[] }>();
  for (const cell of sheet.cells) {
    const line = held.get(cell[axis]) ?? { holds: [], words: [] };
    const ids = content(cell, axis);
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

/** One reading of the workbook, and what it would take to be true. */
interface Judged {
  readonly reading: Reading;
  /** What somebody did: lines deleted or inserted, and cells filled or changed. */
  readonly work: number;
  /** The lines among it. */
  readonly moves: number;
  /** Edited formulas that differ only in what they refer to, which another account may explain. */
  readonly open: number;
  /** Where the formulas say that lines went. */
  readonly claims: ReadonlyMap<string, Readonly<Record<Axis, Claims>>>;
}

interface Task {
  readonly pairs: readonly SheetPair[];
  readonly names: readonly NamePair[];
  readonly removed: ReadonlySet<string>;
}
/** What does not change from one account to the next: the numbers for contents, and new lines. */
type Kept = Map<
  string,
  { readonly number: (content: string) => number; readonly now: Map<string, Line[]> }
>;
/** The simplest account to start from: formulas count only for their shape. */
function start({ pairs, removed }: Task, late: boolean): Reading {
  const sheets = new Map(
    pairs.map(([before, after]): [string, SheetMove] => {
      const content = contents(numbering());
      const axis = (key: Axis) =>
        matchLines(lines(before, key, content), lines(after, key, content), LAST[key], late);
      return [before.name.toLowerCase(), { name: after.name, row: axis("row"), col: axis("col") }];
    }),
  );
  return { sheets, removed };
}

/**
 * A better account, given one: formulas count for where it says their references went. A sheet
 * whose formulas build on one another can bear out a wrong account of itself. `afresh` therefore
 * takes references within the sheet as they are written, and as they would be if copied.
 */
function improve(
  { pairs, removed }: Task,
  kept: Kept,
  last: Judged,
  { late, afresh }: { readonly late: boolean; readonly afresh: boolean },
): Reading {
  const sheets = new Map(last.reading.sheets);
  const reading = { sheets, removed };
  // Each sheet goes by those already done, so that lists of links settle one after another.
  for (const [before, after] of pairs) {
    const name = before.name.toLowerCase();
    const { number, now } = kept.get(name) ?? { number: numbering(), now: new Map() };
    kept.set(name, { number, now });
    const views = afresh ? (["written", "offset"] as const) : (["own"] as const);
    const content = (write: (formula: string, view: View) => string) =>
      contents(
        number,
        ...views.map(
          (as) => (formula: string, cell: BookCell, axis: Axis) =>
            write(formula, { [axis]: cell[axis], as }),
        ),
      );
    const old = content((formula, view) => carry(formula, before.name, reading, view));
    const spelled = content((formula, view) => spell(formula, after.name, view));
    const axis = (key: Axis) => {
      const held = now.get(`${key}${afresh}`) ?? lines(after, key, spelled);
      now.set(`${key}${afresh}`, held);
      return matchLines(lines(before, key, old), held, LAST[key], late, {
        claims: last.claims.get(name)?.[key] ?? new Map(),
      });
    };
    sheets.set(name, { name: after.name, row: axis("row"), col: axis("col") });
  }
  return reading;
}

function judge({ pairs, names }: Task, reading: Reading): Judged {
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
  let cells = 0;
  let open = 0;
  for (const pair of pairs) {
    const move = reading.sheets.get(pair[0].name.toLowerCase())!;
    moves += move.row.moves + move.col.moves;
    const home = { before: pair[0].name, after: pair[1].name };
    eachDifference(pair, reading, (kind, _row, _col, old, now) => {
      if (kind !== "entered") return;
      cells += 1;
      if (
        typeof old?.formula === "string" &&
        typeof now?.formula === "string" &&
        formulaShape(old.formula) === formulaShape(now.formula)
      )
        open += 1;
    });
    const added = { row: new Set(move.row.added), col: new Set(move.col.added) };
    for (const cell of pair[1].cells)
      if (added.row.has(cell.row) || added.col.has(cell.col)) cells += 1;
    const at = keyed(pair[1]);
    for (const cell of pair[0].cells) {
      if (cell.formula === null) continue;
      const row = move.row.pairs.get(cell.row);
      const col = move.col.pairs.get(cell.col);
      const next = row === undefined || col === undefined ? undefined : at(row, col);
      if (typeof next?.formula === "string") claim(cell.formula, next.formula, home);
    }
  }
  for (const [old, now] of names) {
    const home = { before: old.sheet ?? "", after: now.sheet ?? "" };
    claim(old.refersTo, now.refersTo, home);
    if (carry(old.refersTo, home.before, reading) === spell(now.refersTo, home.after)) continue;
    cells += 1;
    if (formulaShape(old.refersTo) === formulaShape(now.refersTo)) open += 1;
  }
  return { reading, work: moves + cells, moves, open, claims };
}

const samePairs = (a: Reading, b: Reading) =>
  [...a.sheets].every(([name, move]) =>
    AXES.every((axis) => {
      const other = b.sheets.get(name)![axis].pairs;
      return (
        move[axis].pairs.size === other.size &&
        [...move[axis].pairs].every(([line, now]) => other.get(line) === now)
      );
    }),
  );

const PASSES = 6;
/** Cells read before the best account so far has to do. T3 gives up on a comparison after 30 s. */
const ENOUGH = 1_500_000;

/**
 * Finds one account of where every line went that serves the whole workbook. Equal lines, and
 * lines that only hold formulas, can be matched in several ways, and an edit can look like a line
 * that moved. The account that would have taken somebody the least work wins.
 */
export function readWorkbook(task: Task): Reading {
  const simpler = (a: Judged, b: Judged) =>
    a.work < b.work || (a.work === b.work && a.moves < b.moves);
  const kept: Kept = new Map();
  const size = task.pairs.reduce((sum, [a, b]) => sum + a.cells.length + b.cells.length, 0);
  let read = 0;
  const weighed = (reading: Reading) => {
    read += size;
    return judge(task, reading);
  };
  let best: Judged | undefined;
  let early: Reading | undefined;
  for (const late of [false, true]) {
    const first = start(task, late);
    // Without equal lines there is only one way to pair them.
    if (early && samePairs(early, first)) break;
    early = first;
    let last = weighed(first);
    if (!best || simpler(last, best)) best = last;
    for (const afresh of [false, true])
      for (let pass = 0; pass < PASSES && last.open > 0 && read < ENOUGH; pass += 1) {
        const how = { late, afresh: afresh && pass === 0 };
        const next = weighed(improve(task, kept, last, how));
        if (simpler(next, best)) best = next;
        const settled = pass > 0 && samePairs(next.reading, last.reading);
        last = next;
        if (settled) break;
      }
    if (best.open === 0 || read >= ENOUGH) break;
  }
  return best!.reading;
}
