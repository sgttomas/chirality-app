import type { WorkbookHandle } from "@betteroffice/xlsx";
import { parseRange } from "~/components/files/office/sheet-cells";
import { formulaText, type Book, type BookCell, type BookName } from "./compare";
import { columnLetters, LAST } from "./references";

/** Every filled cell of a workbook, sheet by sheet, hidden sheets included, and its names. */
export function readBook(workbook: WorkbookHandle): Book {
  const { sheetNames, sheetIds } = workbook.sheetInfo();
  return {
    sheets: sheetNames.map((name, sheet) => ({
      id: sheetIds[sheet]!,
      name,
      cells: markArrays(workbook, sheet, readCells(workbook, sheet)),
    })),
    names: readNames(workbook, sheetNames),
  };
}

/** The cells of a sheet, row by row. The engine hands over as many as fit in a page. */
function readCells(workbook: WorkbookHandle, sheet: number): BookCell[] {
  const cells: BookCell[] = [];
  /** Reads a range as far as a page goes; the last cell it took, when there may be more. */
  const take = (range: string): { row: number; col: number } | null => {
    const page = workbook.exportStructured({
      scope: [{ sheet, range }],
      includeHiddenSheets: true,
      includeHiddenRows: true,
      includeHiddenColumns: true,
      includeDefinedNames: false,
      maxCells: 1_000_000,
      maxBytes: 16_777_216,
    });
    if (!page.ok) throw new Error(`Could not read sheet ${sheet + 1}`);
    let last = null;
    for (const { anchor, displayText: text, formula, value: held } of page.content.sheets[0]
      ?.cells ?? []) {
      if (anchor.kind !== "cell") continue;
      const { top: row, left: col } = parseRange(anchor.a1)!;
      last = { row, col };
      if (held.kind === "unavailable") throw new Error(`Could not read ${anchor.a1}`);
      const value = held.kind === "empty" ? null : held.value;
      const error = held.kind === "error" ? { error: true } : {};
      cells.push({ row, col, text, value, formula, ...error });
    }
    if (!page.content.truncated) return null;
    if (!last) throw new Error(`Could not read ${range}`);
    return last;
  };
  for (let top = 1; ;) {
    let last = take(`A${top}:XFD${LAST.row + 1}`);
    if (!last) return cells;
    top = last.row + 2;
    // The page may have ended within a row.
    while (last && last.col < LAST.col)
      last = take(`${columnLetters(last.col + 1)}${last.row + 1}:XFD${last.row + 1}`);
    if (top > LAST.row + 1) return cells;
  }
}

/** A cell's formula as the cell shows it, or where its result comes from when an array fills it in. */
export function shownFormula(
  workbook: WorkbookHandle,
  at: { readonly sheet: number; readonly row: number; readonly col: number },
  formula: string | null,
): string | null {
  const array = workbook.cell(at.sheet, at.row, at.col).isArrayFormula === true;
  return formula === null && array ? "(array)" : formulaText({ formula, array });
}

/** An array formula fills in cells that otherwise read as if somebody had typed their results. */
function markArrays(workbook: WorkbookHandle, sheet: number, cells: BookCell[]): BookCell[] {
  const array = (cell: BookCell) =>
    workbook.cell(sheet, cell.row, cell.col).isArrayFormula === true;
  const holds = (cell: BookCell) =>
    cell.formula !== null || (cell.value !== null && cell.value !== "");
  if (!cells.some((cell) => cell.formula !== null && array(cell))) return cells.filter(holds);
  // Its results can be empty, which is not the same as nothing there.
  return cells.flatMap((cell) =>
    array(cell) ? { ...cell, array: true } : holds(cell) ? cell : [],
  );
}

/** How the names begin that Excel keeps for itself, such as a sheet's print area. */
const RESERVED = /^_xl(nm|fn|ws|pm|udf|eta|op)\./i;

/** The names of cells and constants, hidden ones too, but for those Excel keeps for itself. */
function readNames(workbook: WorkbookHandle, sheets: readonly string[]): BookName[] {
  const names: BookName[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page = workbook.listDefinedNames({ offset });
    for (const item of page.items)
      if (!RESERVED.test(item.name))
        names.push({
          name: item.name,
          sheet: item.scope === null ? null : (sheets[item.scope] ?? null),
          refersTo: item.refersTo.replace(/^=/, ""),
        });
    offset = page.nextOffset;
  }
  return names;
}
