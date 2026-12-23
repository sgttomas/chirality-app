import { columnLetters, followReferences, formulaShape, type SheetMove } from "./references";

/** A cell as the workbook engine reads it. */
export interface BookCell {
  readonly row: number;
  readonly col: number;
  readonly text: string;
  readonly value: string | number | boolean | null;
  /** Without the leading `=`. */
  readonly formula: string | null;
}
export interface BookSheet {
  readonly id: string;
  readonly name: string;
  readonly cells: readonly BookCell[];
}

export interface CellState {
  readonly text: string;
  readonly formula: string | null;
}
/**
 * `entered`: somebody changed what is in the cell. `calculated`: the same formula gives another
 * result. The rest are whole lines or sheets that came or went.
 */
export type ChangeKind =
  | "entered"
  | "calculated"
  | "row-added"
  | "row-removed"
  | "column-added"
  | "column-removed";
export interface CellChange {
  readonly kind: ChangeKind;
  readonly sheet: string;
  /** Where to look now; for a removed line, where it was. */
  readonly row: number;
  readonly col: number;
  /** The words beside the cell that say what it holds, when the row has any. */
  readonly label: string;
  readonly before: CellState | null;
  readonly after: CellState | null;
}
export interface WorkbookChanges {
  readonly changes: readonly CellChange[];
  readonly sheetsAdded: readonly string[];
  readonly sheetsRemoved: readonly string[];
  readonly sheetsRenamed: readonly { readonly before: string; readonly after: string }[];
}

type Line = { readonly index: number; readonly cells: readonly BookCell[]; readonly key: string };
type Axis = "row" | "col";

const identity = (cell: BookCell) =>
  cell.formula === null ? `v:${String(cell.value)}` : `f:${formulaShape(cell.formula)}`;

function lines(sheet: BookSheet, axis: Axis): Line[] {
  const byIndex = new Map<number, BookCell[]>();
  let last = -1;
  for (const cell of sheet.cells) {
    last = Math.max(last, cell[axis]);
    const list = byIndex.get(cell[axis]);
    if (list) list.push(cell);
    else byIndex.set(cell[axis], [cell]);
  }
  return Array.from({ length: last + 1 }, (_, index) => {
    const cells = byIndex.get(index) ?? [];
    return { index, cells, key: cells.map(identity).sort().join("\u0000") };
  });
}

/** How much two lines hold in common, from 0 to 1. */
function likeness(a: Line, b: Line): number {
  if (a.key === b.key) return 1;
  if (a.cells.length === 0 || b.cells.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const cell of a.cells) counts.set(identity(cell), (counts.get(identity(cell)) ?? 0) + 1);
  let shared = 0;
  for (const cell of b.cells) {
    const left = counts.get(identity(cell)) ?? 0;
    if (left === 0) continue;
    counts.set(identity(cell), left - 1);
    shared += 1;
  }
  return shared / Math.max(a.cells.length, b.cells.length);
}

const MAX_ALIGNMENT = 4_000_000;

type Pair = readonly [before: number, after: number];

/**
 * Pairs the lines of two versions in order, leaving out those only one version has. Lines that
 * appear once in each and did not change settle the order; only what lies between them is weighed.
 */
function align(before: readonly Line[], after: readonly Line[]): Pair[] {
  const pairs: Pair[] = [];
  let from: Pair = [0, 0];
  for (const anchor of [...anchors(before, after), [before.length, after.length] as const]) {
    pairs.push(...weigh(before.slice(from[0], anchor[0]), after.slice(from[1], anchor[1])));
    if (anchor[0] < before.length && anchor[1] < after.length) pairs.push(anchor);
    from = [anchor[0] + 1, anchor[1] + 1];
  }
  return pairs;
}

/** Unchanged lines found once in each version, in the longest run that keeps their order. */
function anchors(before: readonly Line[], after: readonly Line[]): Pair[] {
  const once = (list: readonly Line[]) => {
    const at = new Map<string, number>();
    for (const line of list) if (line.key) at.set(line.key, at.has(line.key) ? -1 : line.index);
    return at;
  };
  const now = once(after);
  const shared = [...once(before)].flatMap(([key, index]): Pair[] => {
    const match = now.get(key) ?? -1;
    return index >= 0 && match >= 0 ? [[index, match]] : [];
  });
  const ends: number[] = [];
  const previous: number[] = [];
  shared.forEach((pair, index) => {
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (shared[ends[middle]!]![1] < pair[1]) low = middle + 1;
      else high = middle;
    }
    previous[index] = low > 0 ? ends[low - 1]! : -1;
    ends[low] = index;
  });
  const run: Pair[] = [];
  for (let index = ends.at(-1) ?? -1; index >= 0; index = previous[index]!)
    run.push(shared[index]!);
  return run.reverse();
}

/**
 * Pairs the lines between two anchors by how much they share. Lines with nothing in common still
 * pair when both sides have one to spare, so a rewritten row reads as changed, not as replaced.
 */
function weigh(before: readonly Line[], after: readonly Line[]): Pair[] {
  const pair = (a: number, b: number): Pair => [before[a]!.index, after[b]!.index];
  const shorter = Math.min(before.length, after.length);
  if ((before.length + 1) * (after.length + 1) > MAX_ALIGNMENT)
    return Array.from({ length: shorter }, (_, index) => pair(index, index));
  const width = after.length + 1;
  const score = new Float64Array((before.length + 1) * width);
  const paired = (a: number, b: number) =>
    pairScore(before[a]!, after[b]!) + score[(a + 1) * width + b + 1]!;
  for (let a = before.length - 1; a >= 0; a -= 1)
    for (let b = after.length - 1; b >= 0; b -= 1)
      score[a * width + b] = Math.max(
        paired(a, b),
        score[(a + 1) * width + b]!,
        score[a * width + b + 1]!,
      );
  const pairs: Pair[] = [];
  for (let a = 0, b = 0; a < before.length && b < after.length;) {
    if (Math.abs(score[a * width + b]! - paired(a, b)) < 1e-9) {
      pairs.push(pair(a, b));
      a += 1;
      b += 1;
    } else if (score[a * width + b] === score[(a + 1) * width + b]) a += 1;
    else b += 1;
  }
  return pairs;
}

/** Blank lines pair readily, but never at the cost of two lines that hold something. */
const pairScore = (a: Line, b: Line) =>
  a.key === "" && b.key === "" ? 0.05 : likeness(a, b) + 0.001;

type Mapped = {
  readonly before: BookSheet;
  readonly after: BookSheet;
  readonly rows: ReadonlyMap<number, number>;
  readonly cols: ReadonlyMap<number, number>;
  readonly move: SheetMove;
  readonly removedRows: readonly number[];
  readonly addedRows: readonly number[];
  readonly removedCols: readonly number[];
  readonly addedCols: readonly number[];
};

function map(before: BookSheet, after: BookSheet): Mapped {
  const axis = (key: Axis) => {
    const old = lines(before, key);
    const now = lines(after, key);
    const pairs = new Map(align(old, now));
    const taken = new Set(pairs.values());
    // An empty line that came or went says nothing by itself.
    const removed = old.filter((line) => !pairs.has(line.index) && line.cells.length > 0);
    const added = now.filter((line) => !taken.has(line.index) && line.cells.length > 0);
    return {
      pairs,
      removed: removed.map((line) => line.index),
      added: added.map((line) => line.index),
      move: (index: number) =>
        index < old.length ? pairs.get(index) : index - old.length + now.length,
    };
  };
  const rows = axis("row");
  const cols = axis("col");
  return {
    before,
    after,
    rows: rows.pairs,
    cols: cols.pairs,
    move: { name: after.name, row: rows.move, col: cols.move },
    removedRows: rows.removed,
    addedRows: rows.added,
    removedCols: cols.removed,
    addedCols: cols.added,
  };
}

/** Excel keeps fifteen significant digits; anything past them is arithmetic noise. */
const comparable = (value: BookCell["value"]) =>
  typeof value === "number" ? Number(value.toPrecision(14)) : value;

function states(before: BookCell | undefined, after: BookCell | undefined) {
  // Two values that round to the same text need their digits to show the difference.
  const digits =
    before?.text === after?.text &&
    typeof before?.value === "number" &&
    typeof after?.value === "number" &&
    before.value !== after.value;
  const state = (cell: BookCell | undefined): CellState | null =>
    cell ? { text: digits ? String(cell.value) : cell.text, formula: cell.formula } : null;
  return { before: state(before), after: state(after) };
}

/** The nearest words to a cell's left. */
function labels(sheet: BookSheet) {
  const rows = new Map<number, BookCell[]>();
  for (const cell of sheet.cells)
    if (cell.formula === null && typeof cell.value === "string" && /\p{L}/u.test(cell.value)) {
      const row = rows.get(cell.row);
      if (row) row.push(cell);
      else rows.set(cell.row, [cell]);
    }
  return (row: number, col: number) =>
    rows
      .get(row)
      ?.findLast((cell) => cell.col < col)
      ?.text.trim()
      .replace(/\s+/g, " ") ?? "";
}

const key = (row: number, col: number) => row * 16384 + col;
const index = (sheet: BookSheet) =>
  new Map(sheet.cells.map((cell) => [key(cell.row, cell.col), cell]));

/** What differs between two versions of a workbook, cell by cell. */
export function compareWorkbooks(
  before: readonly BookSheet[],
  after: readonly BookSheet[],
): WorkbookChanges {
  const pairs = pairSheets(before, after);
  const mapped = pairs.map(([old, now]) => map(old, now));
  const moves = new Map(mapped.map((sheet) => [sheet.before.name.toLowerCase(), sheet.move]));
  const order = new Map(after.map((sheet, at) => [sheet.name, at]));
  const changes = mapped
    .sort((a, b) => order.get(a.after.name)! - order.get(b.after.name)!)
    .flatMap((sheet) => compareSheet(sheet, moves));
  return {
    changes,
    sheetsAdded: after
      .filter((sheet) => !pairs.some(([, now]) => now === sheet))
      .map((sheet) => sheet.name),
    sheetsRemoved: before
      .filter((sheet) => !pairs.some(([old]) => old === sheet))
      .map((sheet) => sheet.name),
    sheetsRenamed: pairs
      .filter(([old, now]) => old.name !== now.name)
      .map(([old, now]) => ({ before: old.name, after: now.name })),
  };
}

function pairSheets(before: readonly BookSheet[], after: readonly BookSheet[]) {
  const pairs: (readonly [BookSheet, BookSheet])[] = [];
  const restBefore = new Set(before);
  const restAfter = new Set(after);
  const take = (old: BookSheet, now: BookSheet | undefined) => {
    if (!now) return;
    pairs.push([old, now]);
    restBefore.delete(old);
    restAfter.delete(now);
  };
  for (const old of before)
    take(
      old,
      [...restAfter].find((sheet) => sheet.name.toLowerCase() === old.name.toLowerCase()),
    );
  // A renamed sheet keeps most of its rows.
  for (const old of [...restBefore]) {
    const rows = new Set(
      lines(old, "row")
        .map((line) => line.key)
        .filter(Boolean),
    );
    if (rows.size === 0) continue;
    take(
      old,
      [...restAfter].find((sheet) => {
        const kept = new Set(
          lines(sheet, "row")
            .map((line) => line.key)
            .filter(Boolean),
        );
        return [...rows].filter((row) => kept.has(row)).length * 2 > Math.max(rows.size, kept.size);
      }),
    );
  }
  return pairs;
}

function compareSheet(sheet: Mapped, moves: ReadonlyMap<string, SheetMove>): CellChange[] {
  const name = sheet.after.name;
  const now = index(sheet.after);
  const label = labels(sheet.after);
  const seen = new Set<number>();
  const changes: CellChange[] = [];
  for (const cell of sheet.before.cells) {
    const row = sheet.rows.get(cell.row);
    const col = sheet.cols.get(cell.col);
    if (row === undefined || col === undefined) continue;
    seen.add(key(row, col));
    const next = now.get(key(row, col));
    const expected =
      cell.formula === null ? null : followReferences(cell.formula, sheet.move, moves);
    const sameContent = next !== undefined && next.formula === expected;
    const sameValue = next !== undefined && comparable(next.value) === comparable(cell.value);
    if (sameContent && sameValue) continue;
    changes.push({
      kind: sameContent && expected !== null ? "calculated" : "entered",
      sheet: name,
      row,
      col,
      label: label(row, col),
      ...states(cell, next),
    });
  }
  const addedRows = new Set(sheet.addedRows);
  const addedCols = new Set(sheet.addedCols);
  for (const cell of sheet.after.cells) {
    if (seen.has(key(cell.row, cell.col)) || addedRows.has(cell.row) || addedCols.has(cell.col))
      continue;
    changes.push({
      kind: "entered",
      sheet: name,
      row: cell.row,
      col: cell.col,
      label: label(cell.row, cell.col),
      ...states(undefined, cell),
    });
  }
  const summary = (from: BookSheet, axis: Axis, at: number): CellState => ({
    text: from.cells
      .filter((cell) => cell[axis] === at && cell.text !== "")
      .map((cell) => cell.text)
      .join(", "),
    formula: null,
  });
  for (const row of sheet.addedRows)
    changes.push({
      kind: "row-added",
      sheet: name,
      row,
      col: 0,
      label: "",
      before: null,
      after: summary(sheet.after, "row", row),
    });
  for (const row of sheet.removedRows)
    changes.push({
      kind: "row-removed",
      sheet: name,
      row,
      col: 0,
      label: "",
      before: summary(sheet.before, "row", row),
      after: null,
    });
  for (const col of sheet.addedCols)
    changes.push({
      kind: "column-added",
      sheet: name,
      row: 0,
      col,
      label: "",
      before: null,
      after: summary(sheet.after, "col", col),
    });
  for (const col of sheet.removedCols)
    changes.push({
      kind: "column-removed",
      sheet: name,
      row: 0,
      col,
      label: "",
      before: summary(sheet.before, "col", col),
      after: null,
    });
  return changes.sort((a, b) => a.row - b.row || a.col - b.col);
}

/** The cell a change is found at. */
export function changeAddress(change: CellChange): string {
  return `${columnLetters(change.col)}${change.row + 1}`;
}
