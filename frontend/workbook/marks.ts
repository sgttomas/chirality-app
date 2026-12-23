import { rangeRect, type CellRange, type GridMeta } from "@betteroffice/xlsx/headless";
import { coverMerges } from "~/components/files/office/sheet-cells";
import type { CellChange } from "./compare";

export interface Mark {
  readonly range: CellRange;
  readonly entered: boolean;
}

/**
 * Outlines, because workbooks already colour their own cells, inputs often in amber. Solid and
 * dashed tell the two apart without colour; the white edge keeps both visible on dark fills.
 */
export const MARK_LINES = {
  entered: { colour: "#d9480f", dash: [] as number[] },
  calculated: { colour: "#1c6fd6", dash: [4, 3] },
};

export function changeMarks(changes: readonly CellChange[], sheet: string): Mark[] {
  return changes.flatMap((change) => {
    if (change.sheet !== sheet || change.kind === "moved" || change.kind.endsWith("-removed"))
      return [];
    return [
      {
        range: {
          top: change.row,
          left: change.col,
          bottom:
            change.kind === "column-added"
              ? 1048575
              : change.kind === "row-added"
                ? (change.through ?? change.row)
                : change.row,
          right:
            change.kind === "row-added"
              ? 16383
              : change.kind === "column-added"
                ? (change.through ?? change.col)
                : change.col,
        },
        entered: change.kind !== "calculated",
      },
    ];
  });
}

export function paintMarks(
  context: CanvasRenderingContext2D,
  input: {
    readonly grid: GridMeta;
    readonly ratio: number;
    readonly headers: { readonly width: number; readonly height: number };
    readonly width: number;
    readonly height: number;
    readonly marks: readonly Mark[];
    readonly merges: readonly CellRange[];
  },
) {
  if (input.marks.length === 0) return;
  const { ratio, headers } = input;
  context.save();
  context.setTransform(ratio, 0, 0, ratio, headers.width * ratio, headers.height * ratio);
  context.beginPath();
  context.rect(0, 0, input.width, input.height);
  context.clip();
  for (const mark of input.marks) {
    const rect = rangeRect(input.grid, coverMerges(mark.range, input.merges));
    if (!rect || rect.w <= 4 || rect.h <= 4) continue;
    const line = mark.entered ? MARK_LINES.entered : MARK_LINES.calculated;
    context.setLineDash([]);
    context.strokeStyle = "rgba(255, 255, 255, 0.9)";
    context.lineWidth = 3;
    context.strokeRect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4);
    context.setLineDash(line.dash);
    context.strokeStyle = line.colour;
    context.lineWidth = 1.5;
    context.strokeRect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4);
  }
  context.restore();
}
