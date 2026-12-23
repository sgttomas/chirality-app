// Matches the rows, or the columns, of two versions of a sheet, and says where a reference to one of
// them may point afterwards. Blank lines hold nothing to match, so their place follows from the
// lines around them.

export interface Line {
  readonly index: number;
  /** What its cells hold, as numbers that stand for equal contents, in ascending order. */
  readonly holds: readonly number[];
  /** The words among them, which name a line even when its numbers are all revised. */
  readonly words: readonly number[];
  readonly key: string;
}

type Pair = readonly [before: number, after: number];

/** What a reference names: one cell, or the first or last line of a range. */
export type Role = "cell" | "start" | "end";

export interface Matched {
  /** Each old line that is still there, and where it is now. */
  readonly pairs: ReadonlyMap<number, number>;
  readonly added: readonly number[];
  readonly removed: readonly number[];
  /** Whether a reference to one old line can read as another now without anybody editing it. */
  readonly follows: (before: number, after: number, role: Role) => boolean;
  /** Whether a line went, taking a reference to it along. */
  readonly gone: (before: number) => boolean;
}

/** The part of two ascending lists that is the same, from 0 to 1. */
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
  return shared / Math.max(a.length, b.length);
}

/** How much two lines hold in common, from 0 to a million. */
function likeness(a: Line, b: Line): number {
  if (a.key === b.key) return 1_000_000;
  const all = common(a.holds, b.holds);
  const share =
    a.words.length > 0 && b.words.length > 0 ? (all + common(a.words, b.words)) / 2 : all;
  // A few equal numbers in two long lines are chance, not a sign that they are the same line.
  return share < 0.1 ? 0 : Math.round(share * 1_000_000);
}

const MAX_TABLE = 4_000_000;
const MAX_STEPS = 300_000_000;

/**
 * Pairs the lines of two versions in order, leaving out those only one version has. Where equal
 * lines make several answers as good, `late` gives the one that pairs as late as possible.
 */
function align(before: readonly Line[], after: readonly Line[], late: boolean): Pair[] {
  return between(before, after, unchanged(before, after), (old, now) => weigh(old, now, late));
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
      for (const id of line.holds) at.set(id, at.has(id) ? -1 : position);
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

/**
 * Pairs lines by how much they share. Lines with nothing in common still pair when both sides have
 * one to spare, so a rewritten row reads as changed, not as replaced.
 */
function weigh(before: readonly Line[], after: readonly Line[], late: boolean): readonly Pair[] {
  if (before.length === 0 || after.length === 0) return [];
  const cells = (list: readonly Line[]) =>
    list.reduce((sum, line) => sum + line.holds.length + line.words.length, 0);
  const width = after.length + 1;
  if (
    (before.length + 1) * width > MAX_TABLE ||
    cells(before) * after.length + cells(after) * before.length > MAX_STEPS
  ) {
    const anchors = telling(before, after);
    if (anchors.length > 0)
      return between(before, after, anchors, (old, now) => weigh(old, now, late));
    return before
      .slice(0, after.length)
      .map((line, position): Pair => [line.index, after[position]!.index]);
  }
  const best = new Float64Array((before.length + 1) * width);
  const worth = new Float64Array(before.length * after.length);
  for (let a = before.length - 1; a >= 0; a -= 1)
    for (let b = after.length - 1; b >= 0; b -= 1) {
      const paired = likeness(before[a]!, after[b]!) + 1_000 + best[(a + 1) * width + b + 1]!;
      worth[a * after.length + b] = paired;
      best[a * width + b] = Math.max(paired, best[(a + 1) * width + b]!, best[a * width + b + 1]!);
    }
  const pairs: Pair[] = [];
  for (let a = 0, b = 0; a < before.length && b < after.length;) {
    const value = best[a * width + b]!;
    const pair = worth[a * after.length + b] === value;
    const skipNew = best[a * width + b + 1] === value;
    const skipOld = best[(a + 1) * width + b] === value;
    if (pair && !(late && (skipNew || skipOld))) {
      pairs.push([before[a]!.index, after[b]!.index]);
      a += 1;
      b += 1;
    } else if (skipNew) b += 1;
    else a += 1;
  }
  return pairs;
}

/** The lines between two matched ones, and what came and went among them. */
interface Gap {
  readonly to: number;
  /** Where the matched lines around it are now. */
  readonly above: number;
  readonly below: number;
  /** How far the matched line above has moved. */
  readonly shift: number;
  readonly came: readonly number[];
  readonly went: readonly number[];
  /** Blank lines that came, or went when below zero. Where among them does not show. */
  readonly blanks: number;
  /** Nothing below settles whether these lines were deleted or only emptied. */
  readonly open: boolean;
}

function settle(before: readonly Line[], after: readonly Line[], matched: readonly Pair[]) {
  const pairs = new Map(matched);
  const taken = new Set(pairs.values());
  const oldLines = new Set(before.map((line) => line.index));
  const newLines = new Set(after.map((line) => line.index));
  const oldLeft = before.filter((line) => !pairs.has(line.index)).map((line) => line.index);
  const newLeft = after.filter((line) => !taken.has(line.index)).map((line) => line.index);
  const gaps: Gap[] = [];
  const added: number[] = [];
  const removed: number[] = [];
  // How many lines had to come or go for these pairs to hold.
  let moves = 0;
  let [a1, b1] = [-1, -1];
  let [o, n] = [0, 0];
  const close = (a2: number, b2: number) => {
    const gone: number[] = [];
    const came: number[] = [];
    while (o < oldLeft.length && oldLeft[o]! < a2) gone.push(oldLeft[o++]!);
    while (n < newLeft.length && newLeft[n]! < b2) came.push(newLeft[n++]!);
    const open = a2 === Infinity;
    const blanks = open ? 0 : a2 - a1 - gone.length - (b2 - b1 - came.length);
    // More blank lines before than now: somebody wrote in some. Fewer: somebody emptied some.
    const stays = (
      lines: number[],
      spare: number,
      filled: ReadonlySet<number>,
      [top, bottom]: Pair,
      [otherTop, otherBottom]: Pair,
      note: (line: number, other: number) => void,
    ) => {
      const used = new Set<number>();
      return lines.filter((line) => {
        const other = [otherTop + line - top, otherBottom - (bottom - line)].find(
          (at) => at > otherTop && at < otherBottom && !filled.has(at) && !used.has(at),
        );
        if (used.size >= spare || other === undefined) return true;
        used.add(other);
        note(line, other);
        return false;
      });
    };
    const cameIn = stays(came, blanks, oldLines, [b1, b2], [a1, a2], (now, old) =>
      pairs.set(old, now),
    );
    const wentOut = stays(gone, -blanks, newLines, [a1, a2], [b1, b2], (old, now) =>
      pairs.set(old, now),
    );
    for (const line of cameIn) added.push(line);
    for (const line of wentOut) removed.push(line);
    const shift = b1 - a1;
    const rest = open ? 0 : b2 - a2 - shift - cameIn.length + wentOut.length;
    moves += cameIn.length + wentOut.length + Math.abs(rest);
    gaps.push({
      to: a2,
      above: b1,
      below: b2,
      shift,
      came: cameIn,
      went: wentOut,
      blanks: rest,
      open,
    });
    [a1, b1] = [a2, b2];
  };
  for (const [a, b] of matched) close(a, b);
  close(Infinity, Infinity);
  const settled = new Map(matched);
  const gapOf = (line: number) => {
    let low = 0;
    let high = gaps.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (gaps[middle]!.to <= line) low = middle + 1;
      else high = middle;
    }
    return gaps[low]!;
  };
  const lost = new Set(removed);
  return {
    pairs,
    added,
    removed,
    moves,
    gone: (line: number) => lost.has(line) || (!settled.has(line) && gapOf(line).blanks < 0),
    follows: (line: number, now: number, role: Role) => {
      const at = settled.get(line);
      if (at !== undefined) return at === now;
      const gap = gapOf(line);
      // The matched lines are spoken for. Only a range closing up on one may reach it.
      if (now < gap.above || now > gap.below) return false;
      if ((now === gap.above && role !== "end") || (now === gap.below && role !== "start"))
        return false;
      const moved = now - line - gap.shift;
      if (gap.open && moved === 0) return true;
      const isLost = lost.has(line);
      if (isLost && role === "cell") return false;
      // A range that loses its last line ends at the one above, and one that loses its first line
      // starts at the one below.
      const inwards = isLost && role === "end" ? 1 : 0;
      const went = gap.went.filter((gone) => gone < line).length + inwards;
      const came = gap.came.filter((fresh) => fresh < now + inwards).length;
      const least = (gap.open ? 0 : came) - went + Math.min(gap.blanks, 0);
      const most = came - (gap.open ? 0 : went) + Math.max(gap.blanks, 0);
      return moved >= least && moved <= most;
    },
  };
}

/** Matches two versions of a sheet's rows or columns; `last` is the final one a sheet can have. */
export function matchLines(before: readonly Line[], after: readonly Line[], last: number): Matched {
  const first = settle(before, after, align(before, after, false));
  // Equal lines can be paired in more ways than one. Another way counts when it is as simple.
  const late = settle(before, after, align(before, after, true));
  const other = late.moves <= first.moves ? late : first;
  // A line cut from one place and put in another takes the references to it along.
  const keys = new Map(before.map((line) => [line.index, line.key]));
  const added = new Set(first.added);
  const moved = new Map(
    after.filter((line) => added.has(line.index)).map((line) => [line.index, line.key] as const),
  );
  return {
    pairs: first.pairs,
    added: first.added,
    removed: first.removed,
    gone: (line) => first.gone(line) || other.gone(line),
    follows: (line, now, role) =>
      // A range to the end of the sheet has nowhere to move.
      (line === last && now === last) ||
      first.follows(line, now, role) ||
      other.follows(line, now, role) ||
      (first.gone(line) && moved.has(now) && moved.get(now) === keys.get(line)),
  };
}
