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
/** The part of all formulas, below one, that points from an old line to a new one. */
type Votes = (before: number, after: number) => number;
/** The same for an old line that went, given the new line that then follows its place. */
type Losses = (before: number, next: number) => number;

/** What a reference names: one cell, or the first or last line of a range. */
export type Role = "cell" | "start" | "end";

/** Where formulas now point that pointed to an old line, and how many do; null when it went. */
export type Claims = Map<string, Map<number | null, number>>;
export const claimKey = (line: number, role: Role) => `${role}:${line}`;

/** One account of where every line went. */
export interface Matched {
  /** Each old line that is still there, and where it is now. */
  readonly pairs: ReadonlyMap<number, number>;
  readonly added: readonly number[];
  readonly removed: readonly number[];
  /** How many lines had to come or go. */
  readonly moves: number;
  /** Where a reference to an old line points now; null when the line went and took it along. */
  readonly place: (line: number, role: Role) => number | null;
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

/** How many of the numbers from 0 up to `size` pass a test that all fail once one does. */
function passing(size: number, test: (at: number) => boolean): number {
  let [low, high] = [0, size];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (test(middle)) low = middle + 1;
    else high = middle;
  }
  return low;
}

const MAX_TABLE = 4_000_000;
const MAX_STEPS = 300_000_000;

/**
 * Pairs the lines of two versions in order, leaving out those only one version has. Where equal
 * lines make several answers as good, `late` gives the one that pairs as late as possible.
 */
function align(
  before: readonly Line[],
  after: readonly Line[],
  late: boolean,
  votes: Votes,
  lost: (line: number) => number,
): Pair[] {
  return between(before, after, unchanged(before, after), (old, now) =>
    weigh(old, now, late, votes, lost),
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

/**
 * Pairs lines by how much they share. Lines with nothing in common still pair when both sides have
 * one to spare, so a rewritten row reads as changed, not as replaced, unless lost references show
 * that it was.
 */
function weigh(
  before: readonly Line[],
  after: readonly Line[],
  late: boolean,
  votes: Votes,
  lost: (line: number) => number,
): readonly Pair[] {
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
      return between(before, after, anchors, (old, now) => weigh(old, now, late, votes, lost));
    return before
      .slice(0, after.length)
      .map((line, position): Pair => [line.index, after[position]!.index]);
  }
  const best = new Float64Array((before.length + 1) * width);
  const worth = new Float64Array(before.length * after.length);
  const drop = before.map((line) => lost(line.index));
  for (let a = before.length - 1; a >= 0; a -= 1)
    best[a * width + after.length] = drop[a]! + best[(a + 1) * width + after.length]!;
  for (let a = before.length - 1; a >= 0; a -= 1)
    for (let b = after.length - 1; b >= 0; b -= 1) {
      // Where formulas point decides only between pairings that are otherwise as good.
      const like = likeness(before[a]!, after[b]!);
      const voted = votes(before[a]!.index, after[b]!.index);
      const alike = like > 0 || voted >= drop[a]! ? like + 1_000 : 0;
      const paired = alike + voted + best[(a + 1) * width + b + 1]!;
      worth[a * after.length + b] = paired;
      best[a * width + b] = Math.max(
        paired,
        best[(a + 1) * width + b]! + drop[a]!,
        best[a * width + b + 1]!,
      );
    }
  const pairs: Pair[] = [];
  for (let a = 0, b = 0; a < before.length && b < after.length;) {
    const value = best[a * width + b]!;
    const pair = worth[a * after.length + b] === value;
    const skipNew = best[a * width + b + 1] === value;
    const skipOld = best[(a + 1) * width + b]! + drop[a]! === value;
    if (pair && !(late && (skipNew || skipOld))) {
      pairs.push([before[a]!.index, after[b]!.index]);
      a += 1;
      b += 1;
    } else if (skipNew) b += 1;
    else a += 1;
  }
  return pairs;
}

/** Lines that all moved alike, first to last. */
interface Stretch {
  readonly first: number;
  readonly last: number;
  readonly shift: number;
}
const MAX_GAP = 250_000;
const MAX_BLANK = 20;

/**
 * Matches the lines between two matched ones, blank or not, so that as few as possible came or
 * went. Blank lines go to blank ones first; where that leaves a choice, the formulas make it.
 */
function fill(
  olds: Stretch,
  news: Stretch,
  filledOld: ReadonlySet<number>,
  filledNew: ReadonlySet<number>,
  votes: Votes,
  losses: Losses,
): Stretch[] {
  const [height, width] = [olds.last - olds.first + 1, news.last - news.first + 1];
  if (height <= 0 || width <= 0) return [];
  const kept = Math.min(height, width);
  const top = { first: olds.first, last: olds.first + kept - 1, shift: news.first - olds.first };
  if (height === width) return [top];
  const worth = (a: number, b: number) =>
    (filledOld.has(a) || filledNew.has(b) ? 1 : 2) + votes(a, b);
  if (height * width > MAX_GAP) {
    // Too many blank lines to weigh each: the ones that came or went stood together.
    const bottom = news.last - olds.last;
    const edges = new Set([0, kept]);
    for (const line of filledNew)
      if (line >= news.first && line <= news.last) edges.add(Math.min(kept, line - news.first));
    for (const line of filledOld)
      if (line >= olds.first && line <= olds.last) edges.add(Math.min(kept, line - olds.first));
    const at = [...edges].sort((x, y) => x - y).at(edges.size > 2 ? 1 : 0)!;
    return [
      { ...top, last: olds.first + at - 1 },
      { first: olds.last - (kept - at) + 1, last: olds.last, shift: bottom },
    ].filter((stretch) => stretch.last >= stretch.first);
  }
  // Every line of the shorter side is matched, so only how far the other runs ahead is open.
  const spare = Math.max(height, width) - kept;
  const cell = (step: number, ahead: number) =>
    height > width
      ? worth(olds.first + step + ahead, news.first + step)
      : worth(olds.first + step, news.first + step + ahead);
  const best = new Float64Array((kept + 1) * (spare + 1));
  const skip = (step: number, ahead: number) =>
    ahead === spare
      ? -1
      : best[step * (spare + 1) + ahead + 1]! +
        (height > width ? losses(olds.first + step + ahead, news.first + step) : 0);
  for (let step = kept; step >= 0; step -= 1)
    for (let ahead = spare; ahead >= 0; ahead -= 1)
      best[step * (spare + 1) + ahead] =
        step === kept
          ? Math.max(0, skip(step, ahead))
          : Math.max(
              cell(step, ahead) + best[(step + 1) * (spare + 1) + ahead]!,
              skip(step, ahead),
            );
  const stretches: Stretch[] = [];
  let ahead = 0;
  for (let step = 0; step < kept; step += 1) {
    while (
      ahead < spare &&
      best[step * (spare + 1) + ahead] !==
        cell(step, ahead) + best[(step + 1) * (spare + 1) + ahead]!
    )
      ahead += 1;
    const line = olds.first + step + (height > width ? ahead : 0);
    const shift = news.first + step + (height > width ? 0 : ahead) - line;
    stretches.push({ first: line, last: line, shift });
  }
  return stretches;
}

/**
 * Matches two versions of a sheet's rows or columns; `last` is the final one a sheet can have.
 * Equal and blank lines can be matched in more ways than one. `claims`, from formulas, choose.
 * With `claims` the lines hold all their contents, so that equal ones are the same line.
 */
export function matchLines(
  before: readonly Line[],
  after: readonly Line[],
  last: number,
  late: boolean,
  full?: { readonly claims: Claims },
): Matched {
  const claims: Claims = full?.claims ?? new Map();
  let all = 1;
  const pointed = new Map<number, Map<number | null, number>>();
  for (const [key, places] of claims) {
    const line = Number(key.split(":")[1]);
    const sum = pointed.get(line) ?? new Map<number | null, number>();
    pointed.set(line, sum);
    for (const [now, count] of places) {
      all += count;
      sum.set(now, (sum.get(now) ?? 0) + count);
    }
  }
  const votes: Votes = (line, now) => (pointed.get(line)?.get(now) ?? 0) / all;
  const lost = (line: number) => (claims.get(claimKey(line, "cell"))?.get(null) ?? 0) / all;
  const losses: Losses = (line, next) => {
    if (claims.size === 0) return 0;
    const count =
      (claims.get(claimKey(line, "start"))?.get(next) ?? 0) +
      (claims.get(claimKey(line, "end"))?.get(next - 1) ?? 0);
    return lost(line) + count / all;
  };
  const matched = align(before, after, late, votes, lost);
  const oldLines = new Set(before.map((line) => line.index));
  const newLines = new Set(after.map((line) => line.index));
  const replaced = before.map((line) => line.index).filter((line) => lost(line) > 0);
  const stretches: Stretch[] = [];
  let moves = 0;
  /** Takes out the lines that gave way to others, as lost references show. */
  const add = ({ first, last: end, shift }: Stretch) => {
    let from = first;
    for (const line of replaced)
      if (line >= from && line <= end && newLines.has(line + shift))
        if (votes(line, line + shift) < lost(line)) {
          if (line > from) stretches.push({ first: from, last: line - 1, shift });
          from = line + 1;
          moves += 2;
        }
    if (from <= end) stretches.push({ first: from, last: end, shift });
  };
  let [a, b] = [-1, -1];
  for (const [toA, toB] of matched) {
    const olds = { first: a + 1, last: toA - 1, shift: 0 };
    const news = { first: b + 1, last: toB - 1, shift: 0 };
    for (const stretch of fill(olds, news, oldLines, newLines, votes, losses)) add(stretch);
    stretches.push({ first: toA, last: toA, shift: toB - toA });
    moves += Math.abs(toA - a - (toB - b));
    [a, b] = [toA, toB];
  }

  const find = (line: number) => passing(stretches.length, (at) => stretches[at]!.last < line);
  /** Where a line above the last matched one is now. */
  const kept = (line: number) => {
    const stretch = stretches[find(line)];
    return stretch && stretch.first <= line ? line + stretch.shift : undefined;
  };
  const reached = new Set<number>();
  const pairs = new Map<number, number>();
  for (const { first, last: end, shift } of stretches)
    if (end - first < 1_000)
      for (let line = first; line <= end; line += 1) {
        reached.add(line + shift);
        if (oldLines.has(line)) pairs.set(line, line + shift);
      }
    else {
      for (const line of oldLines) if (line >= first && line <= end) pairs.set(line, line + shift);
      for (const line of newLines)
        if (line >= first + shift && line <= end + shift) reached.add(line);
    }
  const came = after.map((line) => line.index).filter((line) => !reached.has(line));
  const went = before.map((line) => line.index).filter((line) => !pairs.has(line));

  // Below the last matched line nothing shows whether lines were inserted or written into blank
  // ones, deleted or emptied. References to the lines below say which.
  const tailCame = came.filter((line) => line > b);
  const tailWent = went.filter((line) => line > a);
  moves += tailCame.length + tailWent.length;
  const gone = new Set(tailWent);
  const wentAbove = (line: number) => passing(tailWent.length, (at) => tailWent[at]! < line);
  type Place = (line: number, role: Role) => number | null;
  const stays: Place = (line) => line + b - a;
  /** Everything as far as `to` was deleted, blank or not, and so was all that held something. */
  const deleted =
    (to: number): Place =>
    (line, role) => {
      const went = wentAbove(line) - Math.min(wentAbove(line), wentAbove(to + 1));
      const left = line + b - a - (Math.min(line, to + 1) - a - 1) - went;
      const now = left + passing(tailCame.length, (at) => tailCame[at]! - at <= left);
      if (line > to && !gone.has(line)) return now;
      return role === "cell" ? null : now - (role === "end" ? 1 : 0);
    };
  const pointing = [...claims].flatMap(([key, places]) => {
    const [role, at] = key.split(":") as [Role, string];
    const line = Number(at);
    return line <= a || line === last ? [] : [{ role, line, places }];
  });
  const fits = (tail: Place) => {
    let count = 0;
    for (const { role, line, places } of pointing)
      for (const [now, times] of places)
        if (now === tail(line, now === null ? "cell" : role)) count += times;
    return count;
  };
  // Where some went, a lost reference proves that its own did too, blank or not. Any other blank
  // line went only if more references say so than there are such lines, near enough to look.
  const blank = tailWent.length > 0 ? pointing.filter(({ line }) => !gone.has(line)) : [];
  const proven = blank.reduce(
    (to, { line, places }) => (places.has(null) ? Math.max(to, line) : to),
    a,
  );
  let below = stays;
  let [most, blanks] = [fits(stays), 0];
  for (const to of new Set([a, proven, ...blank.map(({ line }) => line)])) {
    const tail = deleted(to);
    const extra = Math.max(0, to - proven - wentAbove(to + 1) + wentAbove(proven + 1));
    if (extra > MAX_BLANK) continue;
    const fit = fits(tail) - extra;
    if (fit > most) [below, most, blanks] = [tail, fit, extra];
  }
  moves += blanks;

  // A line cut from one place and put in another takes the references to it along.
  const alone = (list: readonly Line[], which: readonly number[]) => {
    const left = new Set(which);
    const at = new Map<string, number | null>();
    for (const line of list)
      if (left.has(line.index)) at.set(line.key, at.has(line.key) ? null : line.index);
    return at;
  };
  const cut = new Map<number, number>();
  const put = full ? alone(after, came) : new Map<string, number | null>();
  for (const [key, line] of alone(before, went)) {
    const now = put.get(key) ?? null;
    if (line !== null && now !== null) cut.set(line, now);
  }

  const place = (line: number, role: Role): number | null => {
    // A range to the end of the sheet has nowhere to move.
    if (line === last) return last;
    const at = kept(line) ?? cut.get(line);
    if (at !== undefined) return at;
    if (line > a) return below(line, role);
    if (role === "cell") return null;
    // A range that loses its last line ends at the one above, and one that loses its first line
    // starts at the one below, or at a new line in between.
    const next = find(line);
    const under = stretches[next]!.first + stretches[next]!.shift;
    const above = next > 0 ? stretches[next - 1]!.last + stretches[next - 1]!.shift : -1;
    const [least, most] = role === "start" ? [above + 1, under] : [above, under - 1];
    const claimed = [...(claims.get(claimKey(line, role)) ?? [])]
      .sort((x, y) => y[1] - x[1])
      .find(([now]) => now !== null && now >= least && now <= most);
    return claimed?.[0] ?? (role === "start" ? under : above);
  };
  return { pairs, added: came, removed: went, moves, place };
}
