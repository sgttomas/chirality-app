import { likenessOf, pairLines, savingOf, type Line } from "./pair";
import { LAST } from "./references";

// Matches the rows, or the columns, of two versions of a sheet, and says where a reference to one of
// them may point afterwards. Blank lines hold nothing to match, so their place follows from the
// lines around them.

/** What a reference names: one cell, or the first or last line of a range. */
export type Role = "cell" | "start" | "end";

/** Where formulas now point that pointed to an old line, and how many do; null when it went. */
export type Claims = Map<string, Map<number | null, number>>;
export const claimKey = (line: number, role: Role) => `${role}:${line}`;

export type Run = readonly [first: number, last: number];

/** How many references bear out that a line went to a new one. */
type Votes = (before: number, after: number) => number;
/** The same for a line that went, given the new line that then follows its place. */
type Losses = (before: number, next: number) => number;

/** One account of where every line went. */
export interface Matched {
  /** Each old line that is still there, and where it is now. */
  readonly pairs: ReadonlyMap<number, number>;
  readonly added: readonly number[];
  readonly removed: readonly number[];
  /** The same for blank lines above the last filled one, as runs from the first to the last. */
  readonly blank: { readonly added: readonly Run[]; readonly removed: readonly Run[] };
  /** How many lines had to come or go. */
  readonly moves: number;
  /** Where a reference to an old line points now; null when the line went and took it along. */
  readonly place: (line: number, role: Role) => number | null;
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
  /** More than all of these together, so that they only choose between equals. */
  all: number,
): Stretch[] {
  const [height, width] = [olds.last - olds.first + 1, news.last - news.first + 1];
  if (height <= 0 || width <= 0) return [];
  const kept = Math.min(height, width);
  const top = { first: olds.first, last: olds.first + kept - 1, shift: news.first - olds.first };
  const large = height * width > MAX_GAP;
  const holds = ({ first }: Stretch, filled: ReadonlySet<number>) =>
    Array.from({ length: height }, (_, at) => first + at).some((line) => filled.has(line));
  if (height === width && (large || !holds(olds, filledOld) || !holds(news, filledNew)))
    return [top];
  const worth = (a: number, b: number) =>
    (filledOld.has(a) || filledNew.has(b) ? 1 : 2) + votes(a, b) / all;
  if (large) {
    // Too many blank lines to weigh each: the ones that came or went stood together.
    const bottom = news.last - olds.last;
    const edges = new Set([0, kept]);
    for (const line of filledNew)
      if (line >= news.first && line <= news.last) edges.add(Math.min(kept, line - news.first));
    for (const line of filledOld)
      if (line >= olds.first && line <= olds.last) edges.add(Math.min(kept, line - olds.first));
    const middle = [...edges].sort((x, y) => x - y).at(edges.size > 2 ? 1 : 0)!;
    return [
      { ...top, last: olds.first + middle - 1 },
      { first: olds.last - (kept - middle) + 1, last: olds.last, shift: bottom },
    ].filter((stretch) => stretch.last >= stretch.first);
  }
  // What the lines from an old one and from a new one on are worth together, last to first.
  const wide = width + 1;
  const best = new Float64Array((height + 1) * wide);
  const pair = (a: number, b: number) =>
    worth(olds.first + a, news.first + b) + best[(a + 1) * wide + b + 1]!;
  const drop = (a: number, b: number) =>
    losses(olds.first + a, news.first + b) / all + best[(a + 1) * wide + b]!;
  for (let a = height - 1; a >= 0; a -= 1) {
    best[a * wide + width] = drop(a, width);
    for (let b = width - 1; b >= 0; b -= 1)
      best[a * wide + b] = Math.max(pair(a, b), drop(a, b), best[a * wide + b + 1]!);
  }
  const stretches: Stretch[] = [];
  for (let [a, b] = [0, 0]; a < height && b < width;) {
    const most = best[a * wide + b]!;
    if (most === pair(a, b)) {
      const line = olds.first + a;
      stretches.push({ first: line, last: line, shift: news.first + b - line });
      [a, b] = [a + 1, b + 1];
    } else if (most === drop(a, b) && (height - a > width - b || most !== best[a * wide + b + 1]))
      a += 1;
    else b += 1;
  }
  return stretches;
}

/** The runs of blank lines from one line to another, given the filled ones in order. */
function unfilled(from: number, to: number, filled: readonly Line[]): Run[] {
  const runs: Run[] = [];
  let first = from;
  for (let at = passing(filled.length, (at) => filled[at]!.index < from); first <= to; at += 1) {
    const stop = Math.min(filled[at]?.index ?? Infinity, to + 1);
    if (stop > first) runs.push([first, stop - 1]);
    first = stop + 1;
  }
  return runs;
}

/**
 * Matches two versions of a sheet's rows or columns; `last` is the final one a sheet can have.
 * Equal and blank lines can be matched in more ways than one. `claims`, from formulas, choose.
 * At first lines pair by how much they look alike. With `claims` they hold all their contents and
 * pair by the work it saves, where a reference elsewhere counts as much as a cell if `cited`.
 * `given` says which filled lines pair, and leaves only the blank ones to match.
 */
export function matchLines(
  before: readonly Line[],
  after: readonly Line[],
  last: number,
  late: boolean,
  full?: { readonly claims: Claims; readonly cited: boolean },
  given?: readonly (readonly [before: number, after: number])[],
): Matched {
  const claims: Claims = full?.claims ?? new Map();
  // For each old line that is named: how many say it went to a new one, or went before one.
  type Said = { readonly to: Map<number | null, number>; readonly before: Map<number, number> };
  const named = new Map<number, Said>();
  const count1 = <K>(counts: Map<K, number>, at: K, count: number) =>
    counts.set(at, (counts.get(at) ?? 0) + count);
  let all = 1;
  for (const [key, places] of claims) {
    const [role, line] = key.split(":");
    const said = named.get(Number(line)) ?? { to: new Map(), before: new Map() };
    named.set(Number(line), said);
    for (const [now, count] of places) {
      // A range is borne out by both its ends.
      const part = role === "cell" ? count : count / 2;
      all += count;
      count1(said.to, now, role === "cell" || now !== null ? part : 0);
      if (role !== "cell" && now !== null)
        count1(said.before, role === "start" ? now : now + 1, part);
    }
  }
  const votes: Votes = (line, now) => named.get(line)?.to.get(now) ?? 0;
  const losses: Losses = (line, next) => {
    const said = named.get(line);
    return said ? (said.to.get(null) ?? 0) + (said.before.get(next) ?? 0) : 0;
  };
  const worth = (old: Line, now: Line) =>
    full ? savingOf(old, now, last === LAST.col) : likenessOf(old, now);
  const choose = () =>
    pairLines(
      before,
      after,
      late,
      (old) => {
        const said = full?.cited ? named.get(old.index) : undefined;
        if (!said) return { pair: (now) => worth(old, now), drop: () => 0 };
        const lost = said.to.get(null) ?? 0;
        return {
          pair: (now) => worth(old, now) + (said.to.get(now.index) ?? 0),
          drop: (next) => lost + (said.before.get(next) ?? 0),
        };
      },
      full !== undefined,
    );
  // Two lines are not worth pairing when that saves less than the blank lines that then have to
  // come on one side of them and go on the other.
  const known = [before, after].map(
    (lines) => new Map(lines.map((line, at) => [line.index, { line, blanks: line.index - at }])),
  );
  const paired = given ?? choose();
  const matched = paired.filter(([a, b], at) => {
    const next = given ? undefined : paired[at + 1];
    if (!full || !next) return true;
    const more = ([old, now]: readonly [number, number]) =>
      known[1]!.get(now)!.blanks - known[0]!.get(old)!.blanks;
    const here = more([a, b]);
    const up = here - (at > 0 ? more(paired[at - 1]!) : 0);
    const down = more(next) - here;
    if (up * down >= 0) return true;
    const spared = Math.abs(up) + Math.abs(down) - Math.abs(up + down);
    return worth(known[0]!.get(a)!.line, known[1]!.get(b)!.line) >= spared;
  });
  const oldLines = new Set(before.map((line) => line.index));
  const newLines = new Set(after.map((line) => line.index));
  const stretches: Stretch[] = [];
  let moves = 0;
  const keep = (first: number, end: number, shift: number) => {
    stretches.push({ first, last: end, shift });
    moves -= 2 * (end - first + 1);
  };
  /** Takes out filled lines that would pair with filled ones: those were weighed already. */
  const add = ({ first, last: end, shift }: Stretch) => {
    let from = first;
    for (let at = passing(before.length, (at) => before[at]!.index < first); ; at += 1) {
      const line = before[at]?.index ?? Infinity;
      if (line > end) break;
      if (!newLines.has(line + shift)) continue;
      if (line > from) keep(from, line - 1, shift);
      from = line + 1;
    }
    if (from <= end) keep(from, end, shift);
  };
  let [a, b] = [-1, -1];
  for (const [toA, toB] of matched) {
    const olds = { first: a + 1, last: toA - 1, shift: 0 };
    const news = { first: b + 1, last: toB - 1, shift: 0 };
    for (const stretch of fill(olds, news, oldLines, newLines, votes, losses, all)) add(stretch);
    stretches.push({ first: toA, last: toA, shift: toB - toA });
    // Every line in between came or went, but for those kept.
    moves += toA - a - 1 + toB - b - 1;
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
  const unsure = tailWent.length > 0 ? pointing.filter(({ line }) => !gone.has(line)) : [];
  const proven = unsure.reduce(
    (to, { line, places }) => (places.has(null) ? Math.max(to, line) : to),
    a,
  );
  let below = stays;
  let [most, blanks] = [fits(stays), 0];
  for (const to of new Set([a, proven, ...unsure.map(({ line }) => line)])) {
    const tail = deleted(to);
    const extra = Math.max(0, to - proven - wentAbove(to + 1) + wentAbove(proven + 1));
    if (extra > MAX_BLANK) continue;
    const fit = fits(tail) - extra;
    if (fit > most) [below, most, blanks] = [tail, fit, to - a - wentAbove(to + 1)];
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
  const blank = { added: [] as Run[], removed: [] as Run[] };
  let [old, now] = [0, 0];
  for (const { first, last: end, shift } of stretches) {
    for (const run of unfilled(old, first - 1, before)) blank.removed.push(run);
    for (const run of unfilled(now, first + shift - 1, after)) blank.added.push(run);
    [old, now] = [end + 1, end + shift + 1];
  }
  return { pairs, added: came, removed: went, blank, moves, place };
}
