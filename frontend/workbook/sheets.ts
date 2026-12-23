import type { Book, BookCell, BookName, BookSheet } from "./compare";
import type { SheetPair } from "./differences";
import { formulaShape, naming, offsets, sheetsNamed } from "./references";
import { FILLED } from "./work";

export type NamePair = readonly [before: BookName, after: BookName];

export function pairNames(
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

/** How often each content occurs in a sheet, wherever it stands, with its formulas written so. */
function tally(sheet: BookSheet, write: (formula: string, cell: BookCell) => string) {
  const counts = new Map<string, number>();
  for (const cell of sheet.cells) {
    const { formula, value } = cell;
    const content =
      formula === null ? `${typeof value}:${String(value)}` : `=${write(formula, cell)}`;
    counts.set(content, (counts.get(content) ?? 0) + 1);
  }
  return counts;
}
type Tally = ReadonlyMap<string, number>;
const sharedOf = (old: Tally, now: Tally) =>
  [...old].reduce((sum, [content, count]) => sum + Math.min(count, now.get(content) ?? 0), 0);
/** How much of the larger of two sheets the other holds too. */
const shareOf = (old: Tally, now: Tally) => {
  const [a, b] = [old, now].map((all) => [...all.values()].reduce((sum, count) => sum + count, 0));
  return sharedOf(old, now) / Math.max(1, a!, b!);
};

/** How many formulas and names read the same but for one sheet they name, and now name another. */
function renamings(before: Book, after: Book) {
  const callers = (book: Book) => {
    const sheets = new Map<string, Map<string, number>>();
    const note = (formula: string, from = "") => {
      for (const sheet of new Set(sheetsNamed(formula))) {
        const counts = sheets.get(sheet) ?? new Map<string, number>();
        const text = from + naming(formula, sheet);
        sheets.set(sheet, counts.set(text, (counts.get(text) ?? 0) + 1));
      }
    };
    for (const { cells } of book.sheets)
      for (const { formula } of cells) if (formula) note(formula);
    for (const { name, refersTo } of book.names) note(refersTo, `${name.toLowerCase()}=`);
    return (sheet: string): Tally => sheets.get(sheet.toLowerCase()) ?? new Map();
  };
  const [old, now] = [callers(before), callers(after)];
  return (before: string, after: string) => sharedOf(old(before), now(after));
}

/** One way the sheets may pair, and what those left over would take to make. */
export interface Pairing {
  readonly pairs: readonly SheetPair[];
  readonly cost: number;
}

/**
 * Pairs sheets by name. The rest pair by what they hold and by the formulas that name them: a
 * renamed sheet keeps most of its cells, or is still named by the same formulas. Where the two
 * disagree, as when somebody keeps a copy of a sheet and renames the other, `least` is asked which
 * way takes less work, for each group of sheets in dispute.
 */
export function pairSheets(
  before: Book,
  after: Book,
  least: (ways: readonly [Pairing, Pairing], disputes: number) => Pairing,
): readonly SheetPair[] {
  const pairs: SheetPair[] = [];
  const left = { before: new Set(before.sheets), after: new Set(after.sheets) };
  for (const old of before.sheets) {
    const now = after.sheets.find((sheet) => sheet.name.toLowerCase() === old.name.toLowerCase());
    if (!now) continue;
    pairs.push([old, now]);
    left.before.delete(old);
    left.after.delete(now);
  }
  if (left.before.size === 0 || left.after.size === 0) return pairs;
  const counts = new Map(
    [...left.before, ...left.after].map((sheet) => [
      sheet,
      {
        shapes: tally(sheet, formulaShape),
        full: tally(sheet, (formula) => formula),
        filled: tally(sheet, (formula, cell) => offsets(formula, sheet.name, cell)),
      },
    ]),
  );
  const renamed = renamings(before, after);
  const alike = [...left.before]
    .flatMap((old) =>
      [...left.after].map((now) => {
        const [a, b] = [counts.get(old)!, counts.get(now)!];
        // Copies of one sheet differ only in what their formulas name.
        const [share, full] = [shareOf(a.shapes, b.shapes), shareOf(a.full, b.full)];
        return { old, now, share, close: share + full, named: renamed(old.name, now.name) };
      }),
    )
    .filter(({ share, named }) => share > 0.5 || named > 0)
    .map((pair) => ({ ...pair, most: pair.share > 0.5 ? pair.close : 0 }));
  type Alike = (typeof alike)[number];
  const matched = (order: (a: Alike, b: Alike) => number) => {
    const [olds, news] = [new Set(left.before), new Set(left.after)];
    return alike.toSorted(order).flatMap(({ old, now }): SheetPair[] => {
      if (!olds.has(old) || !news.has(now)) return [];
      olds.delete(old);
      news.delete(now);
      return [[old, now]];
    });
  };
  // A sheet that came is a copy of the one most like it, with the rest typed or filled.
  const made = (sheet: BookSheet) => {
    const { filled } = counts.get(sheet)!;
    const typed = (other: Tally) =>
      [...filled].reduce(
        (sum, [content, count]) =>
          sum + Math.min(FILLED, Math.max(0, count - (other.get(content) ?? 0))),
        1,
      );
    const others = [...left.before, ...left.after].filter((other) => other !== sheet);
    return Math.min(...others.map((other) => typed(counts.get(other)!.filled)));
  };
  const priced = (more: readonly SheetPair[]): Pairing => {
    const [olds, news] = [0, 1].map((side) => new Set(more.map((pair) => pair[side]!)));
    const gone = [...left.before].filter((sheet) => !olds!.has(sheet)).length;
    const came = [...left.after].filter((sheet) => !news!.has(sheet));
    return {
      pairs: [...pairs, ...more],
      cost: came.reduce((sum, sheet) => sum + made(sheet), gone),
    };
  };
  // What a sheet holds mostly says more than where formulas point now.
  const held = matched((a, b) => b.most - a.most || b.named - a.named || b.close - a.close);
  const cited = matched((a, b) => b.named - a.named || b.close - a.close);
  const groups = disputes(held, cited);
  let best = held;
  for (const group of groups) {
    const other = [
      ...best.filter((pair) => !pair.some((sheet) => group.has(sheet))),
      ...cited.filter((pair) => pair.some((sheet) => group.has(sheet))),
    ];
    const [mine, theirs] = [priced(best), priced(other)];
    if (least([mine, theirs], groups.length) === theirs) best = other;
  }
  return [...pairs, ...best];
}

/** The sheets two ways of pairing disagree on, in groups that do not touch each other. */
function disputes(one: readonly SheetPair[], other: readonly SheetPair[]): Set<BookSheet>[] {
  const within = ([old, now]: SheetPair, all: readonly SheetPair[]) =>
    all.some(([a, b]) => a === old && b === now);
  const apart = [
    ...one.filter((pair) => !within(pair, other)),
    ...other.filter((pair) => !within(pair, one)),
  ];
  return apart.reduce<Set<BookSheet>[]>((groups, pair) => {
    const touched = groups.filter((group) => pair.some((sheet) => group.has(sheet)));
    const rest = groups.filter((group) => !touched.includes(group));
    return [...rest, new Set([...touched.flatMap((group) => [...group]), ...pair])];
  }, []);
}
