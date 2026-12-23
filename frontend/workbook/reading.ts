import { claimKey, matchLines, type Claims, type Matched } from "./align";
import type { BookCell, BookSheet } from "./compare";
import { eachDifference, isWords, keyed, type SheetPair } from "./differences";
import {
  carry,
  compareTargets,
  formulaShape,
  LAST,
  sheetsNamed,
  spell,
  type Own,
  type Reading,
  type SheetMove,
} from "./references";
import { RENAMING, type Line } from "./pair";
import type { NamePair } from "./sheets";

// Finds where every row and column of a workbook went between two versions.

type Axis = "row" | "col";
const AXES = ["row", "col"] as const;

/** Stands a number for what a cell holds, the same one for equal contents. */
type Contents = (cell: BookCell, axis: Axis) => number;

function numbering() {
  const ids = new Map<string, number>();
  return (content: string) => {
    let id = ids.get(content);
    if (id === undefined) ids.set(content, (id = ids.size));
    return id;
  };
}

const contents =
  (
    number: (content: string) => number,
    write: (formula: string, cell: BookCell, axis: Axis) => string,
  ): Contents =>
  (cell, axis) =>
    number(
      cell.formula === null
        ? cell.array
          ? "a"
          : `${typeof cell.value}:${String(cell.value)}`
        : `${cell.array ? "a" : "f"}=${write(cell.formula, cell, axis)}`,
    );

/**
 * The rows or columns that hold something, in order. Cells in lines of the other axis that came
 * or went say nothing about this one.
 */
function lines(
  sheet: BookSheet,
  axis: Axis,
  content: Contents,
  without?: ReadonlySet<number>,
): Line[] {
  const all = new Map<number, { holds: number[]; words: number[] }>();
  for (const cell of sheet.cells) {
    const line = all.get(cell[axis]) ?? { holds: [], words: [] };
    all.set(cell[axis], line);
    if (without?.has(cell[axis === "row" ? "col" : "row"])) continue;
    const held = content(cell, axis);
    line.holds.push(held);
    if (isWords(cell)) line.words.push(held);
  }
  return [...all]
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
/** A simple account to start from: formulas count only for their shape. */
function start({ pairs, removed }: Task): Reading {
  const sheets = new Map(
    pairs.map(([before, after]): [string, SheetMove] => {
      const content = contents(numbering(), formulaShape);
      const axis = (key: Axis) =>
        matchLines(lines(before, key, content), lines(after, key, content), LAST[key], false);
      return [before.name.toLowerCase(), { name: after.name, row: axis("row"), col: axis("col") }];
    }),
  );
  return { sheets, removed };
}

/** A better account, given one: formulas count for where it says their references went. */
function improve(
  { pairs, removed }: Task,
  kept: Kept,
  last: Judged,
  { late, cited }: { readonly late: boolean; readonly cited: boolean },
): Reading {
  const sheets = new Map(last.reading.sheets);
  const reading = { sheets, removed };
  // Each sheet goes by those already done, so that a list of links follows the list it names.
  for (const [before, after] of pairs) {
    const name = before.name.toLowerCase();
    const { number, now } = kept.get(name) ?? { number: numbering(), now: new Map() };
    kept.set(name, { number, now });
    const own = (cell: BookCell, axis: Axis): Own => ({ [axis]: cell[axis] });
    const old = contents(number, (f, cell, axis) =>
      carry(f, before.name, reading, own(cell, axis)),
    );
    const spelled = contents(number, (f, cell, axis) => spell(f, after.name, own(cell, axis)));
    const axis = (key: Axis, other: Matched) => {
      const all = other.added.length === 0;
      const held =
        (all ? now.get(key) : undefined) ?? lines(after, key, spelled, new Set(other.added));
      if (all) now.set(key, held);
      return matchLines(lines(before, key, old, new Set(other.removed)), held, LAST[key], late, {
        claims: last.claims.get(name)?.[key] ?? new Map(),
        cited,
      });
    };
    const row = axis("row", sheets.get(name)!.col);
    sheets.set(name, { name: after.name, row, col: axis("col", row) });
  }
  return reading;
}

/** Nobody types a lost reference, so an account that leaves one unexplained is a poor one. */
const losesMore = (old: BookCell, now: BookCell) =>
  (now.formula?.split("#REF!").length ?? 0) > (old.formula?.split("#REF!").length ?? 1);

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
      cells += old && now && ((isWords(old) && isWords(now)) || losesMore(old, now)) ? RENAMING : 1;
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

/** The sheets in an order that puts those a sheet's formulas name before it, where one exists. */
function byDependence(pairs: readonly SheetPair[]): readonly SheetPair[] {
  const left = new Map(pairs.map((pair) => [pair[0].name.toLowerCase(), pair]));
  const order: SheetPair[] = [];
  const take = (name: string) => {
    const pair = left.get(name);
    if (!pair) return;
    left.delete(name);
    const named = new Set(
      pair[0].cells.flatMap(({ formula }) => (formula ? sheetsNamed(formula) : [])),
    );
    for (const other of named) take(other);
    order.push(pair);
  };
  for (const name of [...left.keys()]) take(name);
  return order;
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
export function readWorkbook(all: Task): Reading {
  const task = { ...all, pairs: byDependence(all.pairs) };
  const simpler = (a: Judged, b: Judged) =>
    a.work < b.work || (a.work === b.work && a.moves < b.moves);
  const kept: Kept = new Map();
  const size = task.pairs.reduce((sum, [a, b]) => sum + a.cells.length + b.cells.length, 0);
  let read = 0;
  const weighed = (reading: Reading) => {
    read += size;
    return judge(task, reading);
  };
  let best = weighed(start(task));
  // Each sheet goes by what it holds, and then also by what refers to it, as sheets that name each
  // other, or themselves, can bear out a wrong account. Ties fall one way and then the other.
  for (const cited of [false, true])
    for (const late of [false, true]) {
      let last = best;
      for (let pass = 0; pass < PASSES && last.open > 0 && read < ENOUGH; pass += 1) {
        const next = weighed(improve(task, kept, last, { late, cited }));
        if (simpler(next, best)) best = next;
        const settled = pass > 0 && samePairs(next.reading, last.reading);
        last = next;
        if (settled) break;
      }
    }
  return best.reading;
}
