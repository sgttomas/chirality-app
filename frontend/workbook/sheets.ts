import type { BookCell, BookName, BookSheet } from "./compare";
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

/** How often each content occurs in a sheet, wherever it stands. */
function tally(sheet: BookSheet) {
  const counts = new Map<string, number>();
  const content = (cell: BookCell) =>
    cell.formula === null
      ? `${typeof cell.value}:${String(cell.value)}`
      : `=${formulaShape(cell.formula)}`;
  for (const cell of sheet.cells) counts.set(content(cell), (counts.get(content(cell)) ?? 0) + 1);
  return counts;
}

/**
 * How often a formula that names one sheet names another in the same cell of the new version, as
 * every one does when a sheet is renamed.
 */
function renamings(pairs: readonly SheetPair[]) {
  const counts = new Map<string, number>();
  for (const [old, now] of pairs) {
    const at = keyed(now);
    for (const { row, col, formula } of old.cells) {
      const next = formula === null ? null : (at(row, col)?.formula ?? null);
      if (formula === null || next === null || formulaShape(formula) !== formulaShape(next))
        continue;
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
  const counts = new Map([...left.before, ...left.after].map((sheet) => [sheet, tally(sheet)]));
  const renamed = renamings(pairs);
  const alike = [...left.before]
    .flatMap((old) =>
      [...left.after].map((now) => {
        let shared = 0;
        for (const [content, count] of counts.get(old)!)
          shared += Math.min(count, counts.get(now)!.get(content) ?? 0);
        const share = shared / Math.max(1, old.cells.length, now.cells.length);
        return { old, now, share, named: renamed(old.name, now.name) };
      }),
    )
    .filter(({ share, named }) => share > 0.5 || named > 0)
    .sort((a, b) => b.named - a.named || b.share - a.share);
  for (const { old, now } of alike) if (left.before.has(old) && left.after.has(now)) take(old, now);
  return pairs;
}
