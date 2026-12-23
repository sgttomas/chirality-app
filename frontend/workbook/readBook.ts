import type { WorkbookHandle } from "@betteroffice/xlsx";
import { parseRange } from "~/components/files/office/sheet-cells";
import { formulaText, type Book, type BookCell, type BookName } from "./compare";

const READ_CELLS = 50_000;
const MAX_CELLS = 5_000_000;

/** Every filled cell of a workbook, sheet by sheet, hidden sheets included, and its names. */
export function readBook(workbook: WorkbookHandle): Book {
  const info = workbook.sheetInfo();
  let total = 0;
  const sheets = info.sheetNames.map((name, sheet) => {
    const id = info.sheetIds[sheet]!;
    // The sheet as stored from a row on, down to its first cell, which jumps over blank stretches.
    const from = (top: number) => {
      const exported = workbook.exportStructured({
        scope: [{ sheet, range: `A${top + 1}:XFD1048576` }],
        includeHiddenSheets: true,
        includeHiddenRows: true,
        includeHiddenColumns: true,
        includeDefinedNames: false,
        maxCells: 1,
      });
      if (!exported.ok) throw new Error(`Could not read ${name}`);
      return exported.content.sheets[0];
    };
    const usedRange = from(0)?.usedRange;
    const used = usedRange ? parseRange(usedRange) : undefined;
    const cells: BookCell[] = [];
    if (!used) return { id, name, cells };
    const width = used.right - used.left + 1;
    const step = Math.max(1, Math.floor(READ_CELLS / width));
    for (let top = used.top; top <= used.bottom; top += step) {
      const next = from(top)?.cells[0]?.anchor;
      if (next?.kind !== "cell") break;
      top = parseRange(next.a1)!.top;
      total += width * Math.min(step, used.bottom - top + 1);
      if (total > MAX_CELLS) throw new Error("too-large");
      const read = workbook.readCells({
        ranges: [
          {
            sheetId: id,
            range: {
              kind: "rowCol",
              start: { row: top, col: used.left },
              end: { row: Math.min(used.bottom, top + step - 1), col: used.right },
            },
          },
        ],
      });
      if (!read.ok) throw new Error(`Could not read ${name}`);
      read.ranges[0]?.cells.forEach((row, r) =>
        row.forEach((cell, c) => {
          const blank = cell.value.kind === "empty" || cell.value.value === "";
          if (blank && cell.formula === null) return;
          cells.push({
            row: top + r,
            col: used.left + c,
            text: cell.displayText,
            value: cell.value.kind === "empty" ? null : cell.value.value,
            formula: cell.formula,
          });
        }),
      );
    }
    return { id, name, cells: markArrays(workbook, sheet, cells) };
  });
  return { sheets, names: readNames(workbook, info.sheetNames) };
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

/** The names people give cells and constants, not the ones Excel keeps for printing and filters. */
function readNames(workbook: WorkbookHandle, sheets: readonly string[]): BookName[] {
  const names: BookName[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page = workbook.listDefinedNames({ offset });
    for (const item of page.items)
      if (!item.hidden && !item.name.toLowerCase().startsWith("_xlnm."))
        names.push({
          name: item.name,
          sheet: item.scope === null ? null : (sheets[item.scope] ?? null),
          refersTo: item.refersTo.replace(/^=/, ""),
        });
    offset = page.nextOffset;
  }
  return names;
}
