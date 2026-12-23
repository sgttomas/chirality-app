import type { WorkbookHandle } from "@betteroffice/xlsx";
import { parseRange } from "~/components/files/office/sheet-cells";
import { formulaText, type Book, type BookCell, type BookName } from "./compare";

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

/** The filled cells of a sheet, row by row. The engine hands over as many as fit in a page. */
function readCells(workbook: WorkbookHandle, sheet: number): BookCell[] {
  const cells: BookCell[] = [];
  for (let top = 0; ;) {
    const page = workbook.exportStructured({
      scope: [{ sheet, range: `A${top + 1}:XFD1048576` }],
      includeHiddenSheets: true,
      includeHiddenRows: true,
      includeHiddenColumns: true,
      includeDefinedNames: false,
      maxCells: 1_000_000,
      maxBytes: 16_777_216,
    });
    if (!page.ok) throw new Error(`Could not read sheet ${sheet + 1}`);
    let last = top;
    for (const { anchor, displayText: text, formula, value: held } of page.content.sheets[0]
      ?.cells ?? []) {
      if (anchor.kind !== "cell") continue;
      const { top: row, left: col } = parseRange(anchor.a1)!;
      last = row;
      if (held.kind === "unavailable") throw new Error(`Could not read ${anchor.a1}`);
      const value = held.kind === "empty" ? null : held.value;
      if (formula !== null || (value !== null && value !== ""))
        cells.push({ row, col, text, value, formula });
    }
    if (!page.content.truncated) return cells;
    if (last === top && top > 0) throw new Error(`Could not read row ${top + 1}`);
    // The page may have ended within its last row, so the next one starts there.
    while (cells.at(-1)?.row === last) cells.pop();
    top = last;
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
  if (!cells.some((cell) => cell.formula !== null && array(cell))) return cells;
  return cells.map((cell) => (array(cell) ? { ...cell, array: true } : cell));
}

/** The names of cells and constants, hidden ones too, but for those Excel keeps for itself. */
function readNames(workbook: WorkbookHandle, sheets: readonly string[]): BookName[] {
  const names: BookName[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page = workbook.listDefinedNames({ offset });
    for (const item of page.items)
      if (!/^_xl/i.test(item.name))
        names.push({
          name: item.name,
          sheet: item.scope === null ? null : (sheets[item.scope] ?? null),
          refersTo: item.refersTo.replace(/^=/, ""),
        });
    offset = page.nextOffset;
  }
  return names;
}
