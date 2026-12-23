// Pairs the filled lines, rows or columns, of two versions of a sheet, in order.

export interface Line {
  readonly index: number;
  /** What its cells hold, as numbers that stand for equal contents, in ascending order. */
  readonly holds: readonly number[];
  /** The words among them, which name a line even when its numbers are all revised. */
  readonly words: readonly number[];
  readonly key: string;
}

export type Pair = readonly [before: number, after: number];
/** What it is worth to pair an old line with a new one, or to leave it out before the new `next`. */
export type Worth = (before: Line) => {
  readonly pair: (after: Line) => number;
  readonly drop: (next: number) => number;
};

/** How many numbers two ascending lists share. */
function common(a: readonly number[], b: readonly number[]): number {
  let shared = 0;
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) {
      shared += 1;
      i += 1;
      j += 1;
    } else if (a[i]! < b[j]!) i += 1;
    else j += 1;
  }
  return shared;
}

/** How much two lines hold in common, from 0 to a million. */
function likeness(a: Line, b: Line): number {
  if (a.key === b.key) return 1_000_000;
  const all = common(a.holds, b.holds) / Math.max(a.holds.length, b.holds.length);
  const share =
    a.words.length > 0 && b.words.length > 0
      ? (all + common(a.words, b.words) / Math.max(a.words.length, b.words.length)) / 2
      : all;
  // A few equal numbers in two long lines are chance, not a sign that they are the same line.
  return share < 0.1 ? 0 : Math.round(share * 1_000_000);
}

/**
 * Pairs lines by how much they look alike. Lines with nothing in common still pair when both sides
 * have one to spare, so that a rewritten row reads as changed, not as replaced.
 */
export const likenessOf = (before: Line, after: Line) => likeness(before, after) + 1_000;

/** What it takes to change words that name a line, where any other cell takes one. */
export const RENAMING = 3;

/**
 * Pairs lines by the work it saves. A line that went and one that came cost one each and every
 * cell filled; a pair costs the cells that differ. A column is `emptied` in one go.
 */
export function savingOf(before: Line, after: Line, emptied: boolean) {
  const [old, now] = [before.holds.length, after.holds.length];
  if (before.key === after.key) return 2 + now;
  const cleared = Math.max(0, old - now);
  const differ =
    now - common(before.holds, after.holds) + (emptied ? Math.min(1, cleared) : cleared);
  const renamed =
    Math.min(before.words.length, after.words.length) - common(before.words, after.words);
  return 2 + now - differ - renamed * (RENAMING - 1);
}

const MAX_TABLE = 4_000_000;
/** Below this many pairs each is weighed; above it, unchanged lines are taken for granted. */
const MAX_WEIGHED = 1_000_000;
const MAX_STEPS = 300_000_000;

/**
 * Pairs the lines of two versions in order, leaving out those only one version has. Where equal
 * lines make several answers as good, `late` gives the one that pairs as late as possible.
 * Otherwise than `exact`, lines that did not change are always paired.
 */
export function pairLines(
  before: readonly Line[],
  after: readonly Line[],
  late: boolean,
  worth: Worth,
  exact: boolean,
): readonly Pair[] {
  if (exact && before.length * after.length <= MAX_WEIGHED)
    return weigh(before, after, late, worth);
  return between(before, after, unchanged(before, after), (old, now) =>
    weigh(old, now, late, worth),
  );
}

function between(
  before: readonly Line[],
  after: readonly Line[],
  anchors: readonly Pair[],
  match: (before: readonly Line[], after: readonly Line[]) => readonly Pair[],
): Pair[] {
  const pairs: Pair[] = [];
  let a = 0;
  let b = 0;
  const upTo = (toA: number, toB: number) => {
    for (const pair of match(before.slice(a, toA), after.slice(b, toB))) pairs.push(pair);
  };
  for (const [atA, atB] of anchors) {
    upTo(atA, atB);
    pairs.push([before[atA]!.index, after[atB]!.index]);
    a = atA + 1;
    b = atB + 1;
  }
  upTo(before.length, after.length);
  return pairs;
}

/** Positions of the lines that did not change and appear once in each version. */
function unchanged(before: readonly Line[], after: readonly Line[]): Pair[] {
  const once = (list: readonly Line[]) => {
    const at = new Map<string, number>();
    list.forEach((line, position) => at.set(line.key, at.has(line.key) ? -1 : position));
    return at;
  };
  const now = once(after);
  const shared: Pair[] = [];
  for (const [key, position] of once(before)) {
    const match = now.get(key) ?? -1;
    if (position >= 0 && match >= 0) shared.push([position, match]);
  }
  return inOrder(shared);
}

/** Positions of the lines that share the most contents found in no other line. */
function telling(before: readonly Line[], after: readonly Line[]): Pair[] {
  const once = (list: readonly Line[]) => {
    const at = new Map<number, number>();
    list.forEach((line, position) => {
      for (const id of line.holds)
        at.set(id, (at.get(id) ?? position) === position ? position : -1);
    });
    return at;
  };
  const now = once(after);
  const votes = new Map<number, Map<number, number>>();
  for (const [id, position] of once(before)) {
    const match = now.get(id) ?? -1;
    if (position < 0 || match < 0) continue;
    const row = votes.get(position) ?? new Map<number, number>();
    row.set(match, (row.get(match) ?? 0) + 1);
    votes.set(position, row);
  }
  const chosen = [...votes].map(([position, row]): Pair => {
    let best: Pair = [-1, 0];
    for (const entry of row) if (entry[1] > best[1]) best = entry;
    return [position, best[0]];
  });
  const taken = new Map<number, number>();
  for (const [, match] of chosen) taken.set(match, (taken.get(match) ?? 0) + 1);
  return inOrder(chosen.filter(([, match]) => taken.get(match) === 1).sort((x, y) => x[0] - y[0]));
}

/** The longest run of pairs, given in the old order, that also keeps the new one. */
function inOrder(shared: readonly Pair[]): Pair[] {
  const ends: number[] = [];
  const previous: number[] = [];
  shared.forEach((pair, index) => {
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (shared[ends[middle]!]![1] < pair[1]) low = middle + 1;
      else high = middle;
    }
    previous[index] = low > 0 ? ends[low - 1]! : -1;
    ends[low] = index;
  });
  const run: Pair[] = [];
  for (let index = ends.at(-1) ?? -1; index >= 0; index = previous[index]!)
    run.push(shared[index]!);
  return run.reverse();
}

/** Finds the pairs worth most together. In long lists, only those that keep nearly in step. */
function weigh(
  before: readonly Line[],
  after: readonly Line[],
  late: boolean,
  worth: Worth,
): readonly Pair[] {
  const [height, width] = [before.length, after.length];
  if (height === 0 || width === 0) return [];
  const cells = (list: readonly Line[]) =>
    list.reduce((sum, line) => sum + line.holds.length + line.words.length, 0);
  // How far apart two lines may be, counted from the top of each list.
  const room = Math.floor(
    Math.min(MAX_TABLE / (height + 1), MAX_STEPS / (cells(before) + cells(after) + 1)),
  );
  const [low, high] = [Math.min(0, width - height), Math.max(0, width - height)];
  const spare = Math.floor((room - (high - low + 1)) / 2);
  if (spare < Math.min(100, height, width)) {
    const anchors = telling(before, after);
    if (anchors.length > 0)
      return between(before, after, anchors, (old, now) => weigh(old, now, late, worth));
    if (spare < 0)
      return before
        .slice(0, width)
        .map((line, position): Pair => [line.index, after[position]!.index]);
  }
  const pad = Math.min(spare, Math.max(height, width));
  const [from, to] = [low - pad, high + pad];
  const span = to - from + 2;
  // One row for each old line, holding the new ones from `a + from` to `a + to`.
  const best = new Float64Array((height + 1) * span).fill(-Infinity);
  const value = (a: number, b: number) =>
    b - a < from || b - a > to ? -Infinity : best[a * span + b - a - from]!;
  const next = (b: number) => after[b]?.index ?? Infinity;
  for (let b = width; b >= Math.max(0, height + from); b -= 1)
    if (b <= height + to) best[height * span + b - height - from] = 0;
  for (let a = height - 1; a >= 0; a -= 1) {
    const { pair, drop } = worth(before[a]!);
    for (let b = Math.min(width, a + to); b >= Math.max(0, a + from); b -= 1)
      best[a * span + b - a - from] = Math.max(
        value(a + 1, b) + drop(next(b)),
        b === width ? -Infinity : value(a, b + 1),
        b === width ? -Infinity : value(a + 1, b + 1) + pair(after[b]!),
      );
  }
  const pairs: Pair[] = [];
  for (let a = 0, b = 0; a < height && b < width;) {
    const here = value(a, b);
    const { pair, drop } = worth(before[a]!);
    const skipNew = value(a, b + 1) === here;
    const skipOld = value(a + 1, b) + drop(next(b)) === here;
    if (value(a + 1, b + 1) + pair(after[b]!) === here && !(late && (skipNew || skipOld))) {
      pairs.push([before[a]!.index, after[b]!.index]);
      a += 1;
      b += 1;
    } else if (skipNew) b += 1;
    else a += 1;
  }
  return pairs;
}
