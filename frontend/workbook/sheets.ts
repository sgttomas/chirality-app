import type { BookName, BookSheet } from "./compare";
import type { SheetPair } from "./differences";
import { formulaShape, naming, sheetsNamed } from "./references";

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
function tally(sheet: BookSheet, write: (formula: string) => string) {
  const counts = new Map<string, number>();
  for (const { formula, value } of sheet.cells) {
    const content = formula === null ? `${typeof value}:${String(value)}` : `=${write(formula)}`;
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

/** How many formulas read the same but for the name of one sheet, and now name another. */
function renamings(pairs: readonly SheetPair[]) {
  const callers = (side: 0 | 1) => {
    const sheets = new Map<string, Map<string, number>>();
    for (const pair of pairs)
      for (const { formula } of pair[side].cells)
        for (const sheet of new Set(formula === null ? [] : sheetsNamed(formula))) {
          const counts = sheets.get(sheet) ?? new Map<string, number>();
          const text = naming(formula!, sheet);
          sheets.set(sheet, counts.set(text, (counts.get(text) ?? 0) + 1));
        }
    return (sheet: string): Tally => sheets.get(sheet.toLowerCase()) ?? new Map();
  };
  const [old, now] = [callers(0), callers(1)];
  return (before: string, after: string) => sharedOf(old(before), now(after));
}

/**
 * Pairs sheets by name. The rest pair by what they hold and by the formulas that name them: a
 * renamed sheet keeps most of its cells, or is still named by the same formulas.
 */
export function pairSheets(before: readonly BookSheet[], after: readonly BookSheet[]): SheetPair[] {
  const pairs: SheetPair[] = [];
  const left = { before: new Set(before), after: new Set(after) };
  const take = (old: BookSheet, now: BookSheet) => {
    pairs.push([old, now]);
    left.before.delete(old);
    left.after.delete(now);
  };
  for (const old of before) {
    const now = after.find((sheet) => sheet.name.toLowerCase() === old.name.toLowerCase());
    if (now) take(old, now);
  }
  if (left.before.size === 0 || left.after.size === 0) return pairs;
  const counts = new Map(
    [...left.before, ...left.after].map((sheet) => [
      sheet,
      { shapes: tally(sheet, formulaShape), full: tally(sheet, (formula) => formula) },
    ]),
  );
  const renamed = renamings(pairs);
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
    // What a sheet holds says more than where formulas point now, unless most of it changed.
    .map((pair) => ({ ...pair, most: pair.share > 0.5 ? pair.close : 0 }))
    .sort((a, b) => b.most - a.most || b.named - a.named || b.close - a.close);
  for (const { old, now } of alike) if (left.before.has(old) && left.after.has(now)) take(old, now);
  return pairs;
}
