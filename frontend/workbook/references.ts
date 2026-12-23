import type { Matched } from "./align";

// Reads a formula's cell references, to tell a formula somebody changed from one that Excel only
// renumbered because rows or columns came or went.

/** Where the lines of an old sheet went, and what the sheet is called now. */
export interface SheetMove {
  readonly name: string;
  readonly row: Matched;
  readonly col: Matched;
}

const SHEET = String.raw`(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*(?::[\p{L}_][\p{L}\p{N}_.]*)?)!`;
const REFERENCE = new RegExp(
  String.raw`(?<sheet>${SHEET})?(?:(?<lost>#REF!)|(?:(?<c1>\$?[A-Z]{1,3})(?<r1>\$?\d{1,7})(?::(?<c2>\$?[A-Z]{1,3})(?<r2>\$?\d{1,7}))?|(?<wc1>\$?[A-Z]{1,3}):(?<wc2>\$?[A-Z]{1,3})|(?<wr1>\$?\d{1,7}):(?<wr2>\$?\d{1,7}))(?![\p{L}\p{N}_.(!]))`,
  "uy",
);

interface End {
  readonly axis: "row" | "col";
  readonly index: number;
  readonly fixed: boolean;
}
interface Reference {
  readonly sheet: string | null;
  /** None when the cells it named are gone. */
  readonly ends: readonly End[];
  readonly range: boolean;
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

const plain = (name: string) => name.replace(/^'|'$/g, "").replaceAll("''", "'").toLowerCase();

function reference(match: RegExpExecArray): Reference {
  const { sheet, lost, c1, r1, c2, r2, wc1, wc2, wr1, wr2 } = match.groups!;
  const end = (axis: End["axis"], text: string | undefined): End[] => {
    if (text === undefined) return [];
    const bare = text.replace("$", "");
    const index = axis === "col" ? columnIndex(bare) : Number(bare) - 1;
    return [{ axis, index, fixed: text !== bare }];
  };
  return {
    sheet: sheet ? plain(sheet.slice(0, -1)) : null,
    ends: lost
      ? []
      : [
          ...end("col", c1 ?? wc1),
          ...end("row", r1 ?? wr1),
          ...end("col", c2 ?? wc2),
          ...end("row", r2 ?? wr2),
        ],
    range: c2 !== undefined || wc1 !== undefined || wr1 !== undefined,
  };
}

/** The formula's references, and the text between them. */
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

/**
 * Whether a formula still says what it said: the same but for the references that rows, columns
 * and sheets carried along when they came, went or took another name.
 */
export function sameFormula(
  before: string,
  after: string,
  home: { readonly before: string; readonly after: string },
  sheets: ReadonlyMap<string, SheetMove>,
): boolean {
  const old = parse(before);
  const now = parse(after);
  return (
    old.length === now.length &&
    old.every((part, at) => {
      const next = now[at]!;
      if (typeof part === "string" || typeof next === "string") return part === next;
      return sameCells(part, next, home, sheets);
    })
  );
}

function sameCells(
  before: Reference,
  after: Reference,
  home: { readonly before: string; readonly after: string },
  sheets: ReadonlyMap<string, SheetMove>,
): boolean {
  const from = before.sheet ?? home.before.toLowerCase();
  const to = after.sheet ?? home.after.toLowerCase();
  const move = sheets.get(from);
  if (before.ends.length > 0 && after.ends.length === 0)
    return (
      move !== undefined &&
      (["row", "col"] as const).some((axis) => {
        const ends = before.ends.filter((end) => end.axis === axis);
        return ends.length > 0 && ends.every((end) => move[axis].gone(end.index));
      })
    );
  if (before.ends.length !== after.ends.length || before.range !== after.range) return false;
  if (before.ends.length === 0) return true;
  if ((move?.name.toLowerCase() ?? from) !== to) return false;
  const role = (at: number) =>
    before.range ? (at < before.ends.length / 2 ? "start" : "end") : "cell";
  return before.ends.every((end, at) => {
    const next = after.ends[at]!;
    if (end.axis !== next.axis || end.fixed !== next.fixed) return false;
    return move
      ? move[end.axis].follows(end.index, next.index, role(at))
      : end.index === next.index;
  });
}

/** The formula with every reference blanked, to recognise a row whose formulas were renumbered. */
export function formulaShape(formula: string): string {
  return parse(formula)
    .map((part) => (typeof part === "string" ? part : "@"))
    .join("");
}
