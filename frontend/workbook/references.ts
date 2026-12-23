// Follows a formula's cell references through rows and columns that were inserted or removed, so a
// formula that Excel only renumbered does not read as a formula somebody changed.

/** Where each old row or column of a sheet sits now; undefined when it was removed. */
export interface SheetMove {
  readonly name: string;
  readonly row: (row: number) => number | undefined;
  readonly col: (col: number) => number | undefined;
}

const REFERENCE =
  /(?<sheet>(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?(?:(?<c1>\$?[A-Z]{1,3})(?<r1>\$?\d{1,7})(?::(?<c2>\$?[A-Z]{1,3})(?<r2>\$?\d{1,7}))?|(?<wc1>\$?[A-Z]{1,3}):(?<wc2>\$?[A-Z]{1,3})|(?<wr1>\$?\d{1,7}):(?<wr2>\$?\d{1,7}))(?![\p{L}\p{N}_.(!])/uy;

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

const plain = (name: string) => name.replace(/^'|'$/g, "").replaceAll("''", "'");
const quoted = (name: string) =>
  /^[\p{L}_][\p{L}\p{N}_.]*$/u.test(name) ? name : `'${name.replaceAll("'", "''")}'`;

/** The nearest line still present, looking inwards from the end of a range. */
function inward(
  move: (index: number) => number | undefined,
  from: number,
  to: number,
): number | undefined {
  const step = from <= to ? 1 : -1;
  // A whole-sheet range has a million rows; its far end past the data never moved.
  for (let index = from, tries = 0; tries < 100_000; index += step, tries += 1) {
    const moved = move(index);
    if (moved !== undefined) return moved;
    if (index === to) return undefined;
  }
  return undefined;
}

/** The formula as Excel would have rewritten it, given how each sheet's rows and columns moved. */
export function followReferences(
  formula: string,
  home: SheetMove,
  sheets: ReadonlyMap<string, SheetMove>,
): string {
  let output = "";
  let at = 0;
  let boundary = true;
  while (at < formula.length) {
    const character = formula[at]!;
    if (character === '"') {
      let end = at + 1;
      while (end < formula.length && !(formula[end] === '"' && formula[end + 1] !== '"'))
        end += formula[end] === '"' ? 2 : 1;
      output += formula.slice(at, end + 1);
      at = end + 1;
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
      output += formula.slice(at, end);
      at = end;
      boundary = false;
      continue;
    }
    REFERENCE.lastIndex = at;
    const match = boundary ? REFERENCE.exec(formula) : null;
    const found = match ? rewrite(match, home, sheets) : undefined;
    if (match && found !== undefined) {
      output += found;
      at += match[0].length;
      boundary = false;
      continue;
    }
    output += character;
    boundary = !/[\p{L}\p{N}_.$'!]/u.test(character);
    at += 1;
  }
  return output;
}

function rewrite(
  match: RegExpExecArray,
  home: SheetMove,
  sheets: ReadonlyMap<string, SheetMove>,
): string | undefined {
  const { sheet, c1, r1, c2, r2, wc1, wc2, wr1, wr2 } = match.groups!;
  const target = sheet ? sheets.get(plain(sheet.slice(0, -1)).toLowerCase()) : home;
  if (!target) return undefined;
  const prefix = sheet ? `${quoted(target.name)}!` : "";
  const col = (text: string, toward?: string) => {
    const index = columnIndex(text.replace("$", ""));
    const moved = inward(target.col, index, toward ? columnIndex(toward.replace("$", "")) : index);
    return moved === undefined ? undefined : `${text[0] === "$" ? "$" : ""}${columnLetters(moved)}`;
  };
  const row = (text: string, toward?: string) => {
    const index = Number(text.replace("$", "")) - 1;
    const moved = inward(target.row, index, toward ? Number(toward.replace("$", "")) - 1 : index);
    return moved === undefined ? undefined : `${text[0] === "$" ? "$" : ""}${moved + 1}`;
  };
  const parts =
    c1 && r1
      ? c2 && r2
        ? [col(c1, c2), row(r1, r2), ":", col(c2, c1), row(r2, r1)]
        : [col(c1), row(r1)]
      : wc1 && wc2
        ? [col(wc1, wc2), ":", col(wc2, wc1)]
        : [row(wr1!, wr2), ":", row(wr2!, wr1)];
  return parts.includes(undefined) ? `${prefix}#REF!` : prefix + parts.join("");
}

/** The formula with every reference blanked, to recognise a row whose formulas were renumbered. */
export function formulaShape(formula: string): string {
  return formula.replace(/\$?[A-Z]{1,3}\$?\d{1,7}/g, "@");
}
