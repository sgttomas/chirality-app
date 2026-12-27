import { COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS } from "@t3tools/contracts/composerContext";
import type { CellRange } from "@betteroffice/xlsx/headless";
import { changeAddress, type CellChange, type CellState, type WorkbookChanges } from "./compare";
import { columnLetters } from "./references";

export interface QuotedCell {
  readonly row: number;
  readonly col: number;
  readonly text: string;
  /** As the cell shows it, with its `=`. */
  readonly formula: string | null;
}

const sheetPrefix = (name: string) =>
  `${/^[\p{L}_][\p{L}\p{N}_.]*$/u.test(name) ? name : `'${name.replaceAll("'", "''")}'`}!`;

export function rangeAddress(range: CellRange): string {
  const start = `${columnLetters(range.left)}${range.top + 1}`;
  if (range.top === range.bottom && range.left === range.right) return start;
  if (range.top === 0 && range.bottom === 1048575)
    return `${columnLetters(range.left)}:${columnLetters(range.right)}`;
  if (range.left === 0 && range.right === 16383) return `${range.top + 1}:${range.bottom + 1}`;
  return `${start}:${columnLetters(range.right)}${range.bottom + 1}`;
}
export const quotedAddress = (sheet: string, range: CellRange) =>
  `${sheetPrefix(sheet)}${rangeAddress(range)}`;

/** One line of a table. Spaces stay, as they can be what changed, and so do marks for line breaks. */
const line = (text: string) => text.replace(/\r\n?|\n/g, "↵");
const table = (rows: readonly (readonly string[])[]) => {
  const widths = rows[0]!.map((_, at) =>
    rows.reduce((width, row) => Math.min(44, Math.max(width, row[at]!.length)), 0),
  );
  return rows
    .map((row) =>
      row
        .map((cell, at) => cell.padEnd(widths[at]!))
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
};
const contents = (state: CellState | null) =>
  state === null ? "(empty)" : (state.formula ?? state.text);

/** The cells as a table the message carries; null when it would not fit whole. */
export function quoteCells(cells: readonly QuotedCell[]): string | null {
  const formulas = cells.some((cell) => cell.formula !== null);
  const text = table([
    ["Cell", "Value", ...(formulas ? ["Formula"] : [])],
    ...cells.map((cell) => [
      `${columnLetters(cell.col)}${cell.row + 1}`,
      line(cell.text),
      ...(formulas ? [line(cell.formula ?? "")] : []),
    ]),
  ]);
  return text.length > COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS ? null : text;
}

const withResult = (state: CellState | null) => `${state?.text} (${state?.formula})`;

/** How a change reads: values when the contents are plain, formulas when they are what changed. */
export function changeText(change: CellChange): {
  readonly before: string;
  readonly after: string;
} {
  const { before, after } = change;
  const both = (show: (state: CellState | null) => string) => ({
    before: show(before),
    after: show(after),
  });
  if (change.kind === "entered" || change.kind === "moved") {
    // A formula can stay the same while the cells it named moved away: only its result tells.
    const same = before !== null && before.formula !== null && before.formula === after?.formula;
    return both(same ? withResult : contents);
  }
  // Results, and whole lines that came or went, read as what they show.
  if (change.moved) return both(withResult);
  const blank = change.through === undefined ? "" : "(blank)";
  return both((state) => (state ? state.text || blank : ""));
}

/** `B6`, or `9:9` and `G:H` for whole rows and columns, as Excel writes them. */
export function changePlace(change: CellChange): string {
  if (change.kind.startsWith("row"))
    return `${change.row + 1}:${(change.through ?? change.row) + 1}`;
  if (change.kind.startsWith("column"))
    return `${columnLetters(change.col)}:${columnLetters(change.through ?? change.col)}`;
  return changeAddress(change);
}

const KINDS: Record<CellChange["kind"], string> = {
  entered: "Entered",
  calculated: "Recalculated",
  moved: "Reference moved",
  "row-added": "Row added",
  "row-removed": "Row removed",
  "column-added": "Column added",
  "column-removed": "Column removed",
};

/** What someone entered comes first: a sent message shows its first lines. */
const ORDER = (change: CellChange) => ["calculated", "moved"].indexOf(change.kind);

/** The changes as one table; null when it would not fit whole. */
export function quoteChanges(result: WorkbookChanges): string | null {
  return changesTable(result, true) ?? changesTable(result, false);
}

/** With what only follows moved cells listed, or counted. */
function changesTable(result: WorkbookChanges, moved: boolean): string | null {
  const listed = result.changes.filter((change) => moved || change.kind !== "moved");
  const names = result.names.filter((name) => moved || !name.moved);
  const row = (change: CellChange) => {
    const { before, after } = changeText(change);
    const place = `${sheetPrefix(change.sheet)}${changePlace(change)}`;
    return [KINDS[change.kind], place, line(change.label), line(before), line(after)];
  };
  const changes = listed.toSorted((a, b) => ORDER(a) - ORDER(b));
  const left = result.changes.length - listed.length + result.names.length - names.length;
  const rest = [
    ...(left ? [`References moved, same result: ${left}`] : []),
    ...result.sheetsAdded.map((sheet) => `Sheet added: ${sheet}`),
    ...result.sheetsRemoved.map((sheet) => `Sheet removed: ${sheet}`),
    ...result.sheetsRenamed.map((sheet) => `Sheet renamed: ${sheet.before} to ${sheet.after}`),
    ...names.map(({ name, before, after, moved: follows }) =>
      before === null
        ? `Name added: ${name} is ${after}`
        : after === null
          ? `Name removed: ${name} was ${before}`
          : `Name ${follows ? "moved" : "changed"}: ${name} was ${before}, is ${after}`,
    ),
  ];
  const text = [
    ...(changes.length
      ? [table([["Change", "Cell", "Label", "Before", "After"], ...changes.map(row)])]
      : []),
    ...(rest.length ? [rest.join("\n")] : []),
  ].join("\n\n");
  return text.length > COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS ? null : text;
}
