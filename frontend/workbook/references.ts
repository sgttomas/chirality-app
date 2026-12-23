import type { Matched, Role } from "./align";

// Reads a formula's cell references, to tell a formula somebody changed from one that Excel only
// renumbered because rows or columns came or went.

/** Where the lines of an old sheet went, and what the sheet is called now. */
export interface SheetMove {
  readonly name: string;
  readonly row: Matched;
  readonly col: Matched;
}
/** One account of a whole workbook: its old sheets by lower-case name, and those that went. */
export interface Reading {
  readonly sheets: ReadonlyMap<string, SheetMove>;
  readonly removed: ReadonlySet<string>;
}

const SHEET = String.raw`(?:#REF|'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*(?::[\p{L}_][\p{L}\p{N}_.]*)?)!`;
const REFERENCE = new RegExp(
  String.raw`(?<sheet>${SHEET})?(?:(?<lost>#REF!)|(?:(?<c1>\$?[A-Z]{1,3})(?<r1>\$?\d{1,7})(?::(?<c2>\$?[A-Z]{1,3})(?<r2>\$?\d{1,7}))?|(?<wc1>\$?[A-Z]{1,3}):(?<wc2>\$?[A-Z]{1,3})|(?<wr1>\$?\d{1,7}):(?<wr2>\$?\d{1,7}))(?![\p{L}\p{N}_.(!]))`,
  "uy",
);

interface End {
  readonly axis: "row" | "col";
  readonly index: number;
  readonly fixed: boolean;
}
/** The final row and column a sheet can have. */
export const LAST = { row: 1_048_575, col: 16_383 };
interface Reference {
  readonly sheet: string | null;
  /** The cells it named are gone. */
  readonly lost: boolean;
  /** None when it covers a whole sheet. */
  readonly ends: readonly End[];
  readonly range: boolean;
  /** What `$` fixes of a whole row or column written out, as in `A$1:A$1048576`. */
  readonly whole: string | null;
}

export function columnIndex(letters: string): number {
  let index = 0;
  for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

export function columnLetters(index: number): string {
  let letters = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26))
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  return letters;
}

const LOST = "#REF!";
const plain = (name: string) => name.replace(/^'|'$/g, "").replaceAll("''", "'").toLowerCase();

function reference(match: RegExpExecArray): Reference {
  const { sheet, lost, c1, r1, c2, r2, wc1, wc2, wr1, wr2 } = match.groups!;
  const end = (axis: End["axis"], text: string | undefined): End[] => {
    if (text === undefined) return [];
    const bare = text.replace("$", "");
    const index = axis === "col" ? columnIndex(bare) : Number(bare) - 1;
    return [{ axis, index, fixed: text !== bare }];
  };
  const range = c2 !== undefined || wc1 !== undefined || wr1 !== undefined;
  const starts = [...end("col", c1 ?? wc1), ...end("row", r1 ?? wr1)];
  const others = [...end("col", c2 ?? wc2), ...end("row", r2 ?? wr2)];
  // `B9:A1` names the same cells as `A1:B9`, and `A1:A1048576` the same as `A:A`.
  const sides = starts.map((start, at): readonly [End, End | undefined] =>
    (others[at]?.index ?? start.index) < start.index ? [others[at]!, start] : [start, others[at]],
  );
  const isWhole = ([start, stop]: readonly [End, End | undefined]) =>
    start.index === 0 && stop?.index === LAST[start.axis] && sides.length > 1;
  const part = sides.filter((side) => !isWhole(side));
  const whole = sides.filter(isWhole).map((side) => side.map((end) => (end!.fixed ? "$" : ".")));
  return {
    sheet: sheet && sheet !== LOST ? plain(sheet.slice(0, -1)) : null,
    lost: lost !== undefined || sheet === LOST,
    ends: lost ? [] : [...part.map(([start]) => start), ...part.flatMap(([, stop]) => stop ?? [])],
    range,
    whole: whole.length > 0 ? whole.join() : null,
  };
}

/** Keeps the answers of a function that is asked the same thing on every pass. */
function remember<T>(answer: (formula: string) => T): (formula: string) => T {
  const known = new Map<string, T>();
  return (formula) => {
    let found = known.get(formula);
    if (found === undefined) known.set(formula, (found = answer(formula)));
    return found;
  };
}

/** The formula's references, and the text between them. */
const read = remember(parse);

function parse(formula: string): (string | Reference)[] {
  const parts: (string | Reference)[] = [];
  let text = "";
  let at = 0;
  let boundary = true;
  const take = (end: number) => {
    text += formula.slice(at, end);
    at = end;
  };
  while (at < formula.length) {
    const character = formula[at]!;
    if (character === '"') {
      let end = at + 1;
      while (end < formula.length && !(formula[end] === '"' && formula[end + 1] !== '"'))
        end += formula[end] === '"' ? 2 : 1;
      take(end + 1);
      boundary = true;
      continue;
    }
    // A structured reference names a table's columns, never cells.
    if (character === "[") {
      let depth = 0;
      let end = at;
      do {
        if (formula[end] === "[") depth += 1;
        if (formula[end] === "]") depth -= 1;
        end += 1;
      } while (end < formula.length && depth > 0);
      take(end);
      boundary = false;
      continue;
    }
    REFERENCE.lastIndex = at;
    const match = boundary ? REFERENCE.exec(formula) : null;
    if (match) {
      parts.push(text, reference(match));
      text = "";
      at += match[0].length;
      boundary = false;
      continue;
    }
    boundary = !/[\p{L}\p{N}_.$'!]/u.test(character);
    take(at + 1);
  }
  parts.push(text);
  return parts;
}

/** The row, the column or both a formula stands on: a reference to it is the same wherever it goes. */
export interface Own {
  readonly row?: number;
  readonly col?: number;
}
const write = (
  sheet: string,
  part: Reference,
  place: (end: End, at: number) => number | string = (end) => end.index,
) =>
  `${sheet}!${part.ends.map((end, at) => `${end.fixed ? "$" : ""}${end.axis}${place(end, at)}`).join(part.range ? ":" : ".")}`;

/** A formula with every reference written out by `put`, which is given the sheet it names. */
const rewrite = (formula: string, home: string, put: (part: Reference, sheet: string) => string) =>
  read(formula)
    .map((part) => {
      if (typeof part === "string") return part;
      const sheet = part.sheet ?? home.toLowerCase();
      return part.lost ? LOST : put(part, sheet);
    })
    .join("\u0000");

const isOwn = (end: End, sheet: string, home: string, own: Own | undefined) =>
  own?.[end.axis] === end.index && sheet === home.toLowerCase();

/** A formula with every reference spelled out, so that equal ones read alike. */
export const spell = (formula: string, home: string, own?: Own): string =>
  rewrite(formula, home, (part, sheet) =>
    write(sheet, part, (end) => (isOwn(end, sheet, home, own) ? "@" : end.index)),
  );

/** The same by how far each reference is from the formula's cell, as copied formulas keep it. */
export const offsets = (
  formula: string,
  home: string,
  from: { readonly row: number; readonly col: number },
): string =>
  rewrite(formula, home, (part, sheet) =>
    write(sheet === home.toLowerCase() ? "" : sheet, part, (end) =>
      end.fixed ? end.index : `~${end.index - from[end.axis]}`,
    ),
  );

const AXES = ["row", "col"] as const;
const roleOf = (part: Reference, at: number): Role =>
  part.range ? (at < part.ends.length / 2 ? "start" : "end") : "cell";

/** Whether the rows, or the columns, that a reference named are all gone. */
function lostOn(axis: End["axis"], part: Reference, settled: readonly (number | null)[]): boolean {
  const ends = settled.filter((_, at) => part.ends[at]!.axis === axis);
  return ends.includes(null) || (ends.length === 2 && ends[1]! < ends[0]!);
}

/** The same, for an old formula, after its references went where the reading says. */
export const carry = (formula: string, home: string, reading: Reading, own?: Own): string =>
  rewrite(formula, home, (part, from) => {
    if (reading.removed.has(from)) return LOST;
    const move = reading.sheets.get(from);
    if (!move) return write(from, part);
    const stays = part.ends.map((end) => isOwn(end, from, home, own));
    const settled = part.ends.map((end, at) => move[end.axis].place(end.index, roleOf(part, at)));
    for (const axis of AXES)
      if (
        !part.ends.some((end, at) => stays[at] && end.axis === axis) &&
        lostOn(axis, part, settled)
      )
        return LOST;
    return write(move.name.toLowerCase(), part, (_, at) => (stays[at] ? "@" : settled[at]!));
  });

/**
 * How far the references of a new formula are from where the reading says the old ones went. A
 * change filled across cells moves them all alike. Null when more than the references differ.
 */
export function redirected(
  before: string,
  after: string,
  home: { readonly before: string; readonly after: string },
  reading: Reading,
): string | null {
  if (formulaShape(before) !== formulaShape(after)) return null;
  const now = read(after);
  const shifts = new Set<string>();
  for (const [at, part] of read(before).entries()) {
    const next = now[at]!;
    if (typeof part === "string" || typeof next === "string") continue;
    const from = part.sheet ?? home.before.toLowerCase();
    const to = next.sheet ?? home.after.toLowerCase();
    const move = reading.sheets.get(from);
    const alike =
      part.range === next.range && part.lost === next.lost && part.ends.length === next.ends.length;
    if (!move || !alike || move.name.toLowerCase() !== to) {
      if (from !== to || !alike) shifts.add(`${from}>${to}`);
      continue;
    }
    for (const [place, end] of part.ends.entries()) {
      const { index, fixed } = next.ends[place]!;
      const went = move[end.axis].place(end.index, roleOf(part, place));
      if (went !== index) shifts.add(`${to} ${end.axis} ${went === null ? "lost" : index - went}`);
      if (fixed !== end.fixed) shifts.add(`${to} ${end.axis} $`);
    }
  }
  return [...shifts].sort().join();
}

/** Notes where each reference of an old formula points in the new one, if only those differ. */
export function compareTargets(
  before: string,
  after: string,
  home: { readonly before: string; readonly after: string },
  reading: Reading,
  note: (sheet: string, axis: End["axis"], line: number, role: Role, now: number | null) => void,
) {
  const old = read(before);
  const now = read(after);
  const alike =
    old.length === now.length &&
    old.every((part, at) => {
      const next = now[at]!;
      return typeof part === "string" || typeof next === "string"
        ? part === next
        : next.lost || (part.ends.length === next.ends.length && part.range === next.range);
    });
  if (!alike) return;
  old.forEach((part, at) => {
    const next = now[at]!;
    if (typeof part === "string" || typeof next === "string") return;
    const sheet = part.sheet ?? home.before.toLowerCase();
    const target = next.sheet ?? home.after.toLowerCase();
    const move = reading.sheets.get(sheet);
    if (!move) return;
    if (!next.lost) {
      if (move.name.toLowerCase() !== target) return;
      for (const [place, end] of part.ends.entries())
        note(sheet, end.axis, end.index, roleOf(part, place), next.ends[place]!.index);
      return;
    }
    // Its rows went or its columns did. Until the reading knows which, it may be either.
    const settled = part.ends.map((end, at) => move[end.axis].place(end.index, roleOf(part, at)));
    const known = AXES.filter((axis) => lostOn(axis, part, settled));
    const half = part.ends.length / 2;
    for (const [place, end] of part.ends.entries()) {
      if (known.length > 0 && !known.includes(end.axis)) continue;
      note(sheet, end.axis, end.index, roleOf(part, place), null);
      // A range says which line went only when it covered no other.
      if (part.range && place < half && part.ends[half + place]!.index === end.index)
        note(sheet, end.axis, end.index, "cell", null);
    }
  });
}

/** Whether two formulas alike otherwise differ in what `$` fixes of a whole row or column. */
export const refixed = (before: string, after: string) => {
  const now = read(after);
  return read(before).some((part, at) => {
    const next = now[at];
    if (typeof part === "string" || next === undefined || typeof next === "string") return false;
    return part.whole !== null && next.whole !== null && part.whole !== next.whole;
  });
};

/** A formula that names a sheet, as it reads whatever that sheet is called and wherever it stands. */
export const naming = (formula: string, name: string): string =>
  rewrite(formula, "", (part, sheet) =>
    sheet === "" ? "@" : write(sheet === name ? "?" : sheet, part),
  );

/** The other sheets a formula names, in lower case. */
export const sheetsNamed = (formula: string): readonly string[] =>
  read(formula).flatMap((part) => (typeof part === "string" || !part.sheet ? [] : [part.sheet]));

/** The formula with every reference blanked, to recognise a row whose formulas were renumbered. */
export const formulaShape = remember((formula) =>
  read(formula)
    .map((part) => (typeof part === "string" ? part : "@"))
    .join(""),
);
