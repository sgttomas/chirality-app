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
import type { Line } from "./pair";
import type { NamePair } from "./sheets";
import { measure, type Work } from "./work";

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

/** One account of the workbook, and what it would take to be true. */
interface Judged {
  readonly reading: Reading;
  readonly work: Work;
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

/** The lines of both versions of a sheet, with formulas as an account carries them. */
function holding([before, after]: SheetPair, reading: Reading, kept: Kept) {
  const name = before.name.toLowerCase();
  const { number, now } = kept.get(name) ?? { number: numbering(), now: new Map() };
  kept.set(name, { number, now });
  const own = (cell: BookCell, axis: Axis): Own => ({ [axis]: cell[axis] });
  const old = contents(number, (f, cell, axis) => carry(f, before.name, reading, own(cell, axis)));
  const spelled = contents(number, (f, cell, axis) => spell(f, after.name, own(cell, axis)));
  return (key: Axis, other: Matched): readonly [Line[], Line[]] => {
    const all = other.added.length === 0;
    const held =
      (all ? now.get(key) : undefined) ?? lines(after, key, spelled, new Set(other.added));
    if (all) now.set(key, held);
    return [lines(before, key, old, new Set(other.removed)), held];
  };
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
    const held = holding([before, after], reading, kept);
    const axis = (key: Axis, other: Matched) =>
      matchLines(...held(key, other), LAST[key], late, {
        claims: last.claims.get(name)?.[key] ?? new Map(),
        cited,
      });
    const row = axis("row", sheets.get(name)!.col);
    sheets.set(name, { name: after.name, row, col: axis("col", row) });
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
  for (const [before, after] of pairs) {
    const move = reading.sheets.get(before.name.toLowerCase())!;
    const at = keyed(after);
    for (const cell of before.cells) {
      if (cell.formula === null) continue;
      const row = move.row.pairs.get(cell.row);
      const col = move.col.pairs.get(cell.col);
      const next = row === undefined || col === undefined ? undefined : at(row, col);
      if (typeof next?.formula === "string")
        claim(cell.formula, next.formula, { before: before.name, after: after.name });
    }
  }
  for (const [old, now] of names)
    claim(old.refersTo, now.refersTo, { before: old.sheet ?? "", after: now.sheet ?? "" });
  return { reading, work: measure(pairs, names, reading), claims };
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

/**
 * The same account with a line that holds edits changed for one beside it that came or went. Lines
 * pair for what they save by themselves, and what a new line then takes to type can tip the balance.
 */
function* slid({ pairs }: Task, kept: Kept, { reading, claims }: Judged): Generator<Reading> {
  for (const pair of pairs) {
    const name = pair[0].name.toLowerCase();
    const move = reading.sheets.get(name)!;
    if (AXES.every((key) => move[key].added.length + move[key].removed.length === 0)) continue;
    const edited = { row: new Set<number>(), col: new Set<number>() };
    eachDifference(pair, reading, (kind, row, col) => {
      if (kind === "entered") for (const key of AXES) edited[key].add(key === "row" ? row : col);
    });
    const held = holding(pair, reading, kept);
    for (const key of AXES) {
      const { added, removed, pairs: went } = move[key];
      const [before, after] = held(key, move[key === "row" ? "col" : "row"]);
      const filled = new Set(after.map((line) => line.index));
      const given = [...went].filter(([, now]) => filled.has(now)).sort((a, b) => a[0] - b[0]);
      const other = (at: number, to: [number, number]) => {
        const full = { claims: claims.get(name)?.[key] ?? new Map(), cited: false };
        const matched = matchLines(before, after, LAST[key], false, full, given.with(at, to));
        return {
          ...reading,
          sheets: new Map(reading.sheets).set(name, { ...move, [key]: matched }),
        };
      };
      for (const [side, which] of [added, removed].entries())
        for (const line of which) {
          const next = given.findIndex((pair) => pair[side === 0 ? 1 : 0] > line);
          const below = next < 0 ? given.length : next;
          for (const at of [below - 1, below]) {
            const beside = given[at];
            if (beside && edited[key].has(beside[1]))
              yield other(at, side === 0 ? [beside[0], line] : [line, beside[1]]);
          }
        }
    }
  }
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
export function readWorkbook(all: Task): { readonly reading: Reading; readonly cost: number } {
  const task = { ...all, pairs: byDependence(all.pairs) };
  const simpler = ({ work: a }: Judged, { work: b }: Judged) =>
    (a.cost - b.cost || a.entries - b.entries || a.moves - b.moves) < 0;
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
      for (let pass = 0; pass < PASSES && last.work.open > 0 && read < ENOUGH; pass += 1) {
        const next = weighed(improve(task, kept, last, { late, cited }));
        if (simpler(next, best)) best = next;
        const settled = pass > 0 && samePairs(next.reading, last.reading);
        last = next;
        if (settled) break;
      }
    }
  // Slide lines to a cheaper place, for as long as that finds one and there is something to explain.
  for (let found = true; found && best.work.entries > best.work.moves;) {
    found = false;
    for (const reading of slid(task, kept, best)) {
      if (read >= ENOUGH) break;
      const next = weighed(reading);
      if (!simpler(next, best)) continue;
      best = next;
      found = true;
      break;
    }
  }
  return { reading: best.reading, cost: best.work.cost };
}
