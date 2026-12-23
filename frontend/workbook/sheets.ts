import type { BookName, BookSheet } from "./compare";
import { keyed, type SheetPair } from "./differences";
import { formulaShape, sheetsNamed } from "./references";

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
/** How much of the larger of two sheets the other holds too. */
function shareOf(old: ReadonlyMap<string, number>, now: ReadonlyMap<string, number>) {
  let [shared, before, after] = [0, 0, 0];
  for (const count of now.values()) after += count;
  for (const [content, count] of old) {
    before += count;
    shared += Math.min(count, now.get(content) ?? 0);
  }
  return shared / Math.max(1, before, after);
}

/**
 * How often a formula that names one sheet names another in the same cell of the new version, or
 * in the only one like it, as every one does when a sheet is renamed.
 */
function renamings(pairs: readonly SheetPair[]) {
  const counts = new Map<string, number>();
  for (const [old, now] of pairs) {
    const at = keyed(now);
    const only = new Map<string, string | null>();
    for (const { formula } of now.cells) {
      const shape = formula === null ? null : formulaShape(formula);
      if (shape !== null) only.set(shape, only.has(shape) ? null : formula);
    }
    for (const { row, col, formula } of old.cells) {
      if (formula === null) continue;
      const shape = formulaShape(formula);
      const same = at(row, col)?.formula ?? null;
      const next = same !== null && formulaShape(same) === shape ? same : only.get(shape);
      if (!next) continue;
      const [before, after] = [sheetsNamed(formula), sheetsNamed(next)];
      for (const [place, name] of before.entries()) {
        const key = `${name}\u0000${after[place]}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  return (before: string, after: string) =>
    counts.get(`${before}\u0000${after}`.toLowerCase()) ?? 0;
}

/**
 * Pairs sheets by name. The rest pair by what they hold and by the formulas that name them: a
 * renamed sheet keeps most of its cells, or is still named where it was.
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
    // What a sheet holds says more than where one formula points now.
    .sort(
      (a, b) =>
        Number(b.share > 0.5) - Number(a.share > 0.5) || b.named - a.named || b.close - a.close,
    );
  for (const { old, now } of alike) if (left.before.has(old) && left.after.has(now)) take(old, now);
  return pairs;
}
