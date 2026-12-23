import type { WorkbookHandle } from "@betteroffice/xlsx";
import { parseRange } from "~/components/files/office/sheet-cells";
import type { BookCell, BookSheet } from "./compare";

const READ_CELLS = 50_000;
const MAX_CELLS = 5_000_000;

/** Every filled cell of a workbook, sheet by sheet, hidden sheets included. */
export function readBook(workbook: WorkbookHandle): BookSheet[] {
  const info = workbook.sheetInfo();
  let total = 0;
  return info.sheetNames.map((name, sheet) => {
    const id = info.sheetIds[sheet]!;
    const exported = workbook.exportStructured({
      scope: [{ sheet, range: "A1:XFD1048576" }],
      includeHiddenSheets: true,
      includeDefinedNames: false,
      maxCells: 1,
    });
    const usedRange = exported.ok ? exported.content.sheets[0]?.usedRange : undefined;
    const used = usedRange ? parseRange(usedRange) : undefined;
    const cells: BookCell[] = [];
    if (!used) return { id, name, cells };
    const width = used.right - used.left + 1;
    total += width * (used.bottom - used.top + 1);
    if (total > MAX_CELLS) throw new Error("too-large");
    const step = Math.max(1, Math.floor(READ_CELLS / width));
    for (let top = used.top; top <= used.bottom; top += step) {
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
          if (cell.value.kind === "empty" && cell.formula === null) return;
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
    return { id, name, cells };
  });
}
