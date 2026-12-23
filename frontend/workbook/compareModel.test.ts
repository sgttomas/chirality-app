import { expect, it } from "vite-plus/test";
import { compareWorkbooks, type Book, type BookCell, type CellChange } from "./compare";

// How references move, modelled by identity: a reference holds the row and column themselves, so
// what it reads as follows by itself. Nothing here shares code with the comparison.
interface Line {
  readonly id: number;
  readonly blank: boolean;
}
interface Ends {
  first: Line;
  last: Line;
}
/** Null once the cells it named are gone. */
type Reference = { row: Ends; col: Ends; readonly range: boolean } | null;
/** `was` moves with the lines as if nobody had edited the reference. */
interface Pointer {
  at: Reference;
  was: Reference;
}

let seed = 1;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const int = (n: number) => Math.floor(random() * n);
const pick = <T>(list: readonly T[]) => list[int(list.length)]!;
let ids = 0;
const line = (blank = false): Line => ({ id: ++ids, blank });
const letters = (index: number) => String.fromCharCode(65 + index);
const place = (sheet: string, row: number, col: number) => `${sheet}!${row},${col}`;

function book(
  rows: readonly Line[],
  cols: readonly Line[],
  edited: ReadonlySet<number>,
  pointers: readonly Pointer[],
  linked: Line,
): Book {
  const cell = (row: number, col: number, value: string | number, formula?: string): BookCell => ({
    row,
    col,
    text: String(value),
    value,
    formula: formula ?? null,
  });
  const write = (at: Reference) => {
    if (!at) return "SUM(S!#REF!)";
    const name = (col: Line, row: Line) => `${letters(cols.indexOf(col))}${rows.indexOf(row) + 1}`;
    const first = name(at.col.first, at.row.first);
    return `SUM(S!${first}${at.range ? `:${name(at.col.last, at.row.last)}` : ""})`;
  };
  return {
    names: [],
    sheets: [
      {
        id: "1",
        name: "S",
        cells: rows.flatMap((row, r) =>
          row.blank
            ? []
            : cols.map((col, c) => {
                if (c === 0) return cell(r, c, `Item ${row.id}`);
                if (r === 0) return cell(r, c, `Heading ${col.id}`);
                const value = row.id * 1_000 + col.id * 7.25;
                return cell(r, c, c === 1 && edited.has(row.id) ? value + 1 : value);
              }),
        ),
      },
      {
        id: "2",
        name: "T",
        cells: pointers.flatMap(({ at }, r) => [
          cell(r, 0, `Result ${r}`),
          cell(r, 1, 0, write(at)),
        ]),
      },
      // A list that holds nothing but links to the first, one row each.
      {
        id: "3",
        name: "Links",
        cells: rows
          .filter((row) => !row.blank)
          .flatMap((row, r) => {
            const col = cols.indexOf(linked);
            const at = rows.indexOf(row) + 1;
            return [
              cell(r, 0, `Item ${row.id}`, `S!A${at}`),
              cell(r, 1, row.id, col < 0 ? "S!#REF!" : `S!${letters(col)}${at}`),
            ];
          }),
      },
    ],
  };
}

const same = (a: Reference, b: Reference) =>
  a === b ||
  (a !== null &&
    b !== null &&
    (["row", "col"] as const).every(
      (axis) => a[axis].first === b[axis].first && a[axis].last === b[axis].last,
    ));

/** Changes a workbook the way a person might, and says which cells they edited. */
function history(trial: number) {
  seed = trial * 104729;
  ids = 0;
  const rows: Line[] = [];
  // Not two blank rows together: which of them went would make no difference to the file.
  for (let left = 6 + int(9); left > 0; left -= 1)
    rows.push(line(rows.length > 1 && !rows.at(-1)!.blank && random() < 0.12));
  rows.push(line());
  const cols = Array.from({ length: 4 + int(5) }, () => line());
  const original = new Set([...rows, ...cols]);
  const height = [...rows];
  const width = cols.length;
  const ends = (lines: readonly Line[], range: boolean): Ends => {
    const [a, b] = [int(lines.length), int(lines.length)].sort((x, y) => x - y);
    return { first: lines[a!]!, last: lines[range ? b! : a!]! };
  };
  const pointers = Array.from({ length: 6 }, (): Pointer => {
    const range = random() < 0.6;
    const at = { row: ends(rows, range), col: ends(cols, range), range };
    return { at, was: at };
  });
  const linked = cols[1]!;
  const before = book(rows, cols, new Set(), pointers, linked);
  const log: string[] = [];

  const without = (at: Reference, axis: "row" | "col", lines: readonly Line[], out: Line) => {
    if (!at || (at[axis].first !== out && at[axis].last !== out)) return at;
    if (at[axis].first === at[axis].last) return null;
    const index = lines.indexOf(out);
    const moved = { ...at[axis] };
    if (moved.first === out) moved.first = lines[index + 1]!;
    else moved.last = lines[index - 1]!;
    return { ...at, [axis]: moved };
  };
  // Lines inserted and removed in one place can also read as lines rewritten. Most histories do one
  // or the other to their rows, and to their columns.
  const mixed = trial % 4 === 0;
  const inserts = { row: random() < 0.5, col: random() < 0.5 };
  for (let step = int(4); step > 0; step -= 1) {
    const axis = random() < 0.6 ? "row" : "col";
    const lines = axis === "row" ? rows : cols;
    const at = 1 + int(lines.length - 1);
    if (mixed ? random() < 0.5 : inserts[axis]) {
      lines.splice(at, 0, line());
      log.push(`insert ${axis} ${at + 1}`);
    } else if (lines.length > 4) {
      const out = lines[at]!;
      for (const pointer of pointers) {
        pointer.at = without(pointer.at, axis, lines, out);
        pointer.was = without(pointer.was, axis, lines, out);
      }
      lines.splice(at, 1);
      log.push(`remove ${axis} ${at + 1}`);
    }
  }
  const edited = new Set<number>();
  for (let step = int(4); step > 0; step -= 1) {
    const row = pick(rows);
    if (random() < 0.3 && rows.indexOf(row) > 0 && original.has(cols[1]!)) {
      edited.add(row.id);
      log.push(`edit item ${row.id}`);
      continue;
    }
    // One end of one reference, by one line: the edit that is hardest to see.
    const pointer = pick(pointers);
    if (!pointer.at) continue;
    const axis = random() < 0.5 ? "row" : "col";
    const lines = axis === "row" ? rows : cols;
    const moved = { ...pointer.at[axis] };
    const end = random() < 0.5 ? "first" : "last";
    const to = lines[lines.indexOf(moved[end]) + (random() < 0.5 ? 1 : -1)];
    if (!to) continue;
    moved[end] = to;
    if (!pointer.at.range) moved.first = moved.last = to;
    if (lines.indexOf(moved.first) > lines.indexOf(moved.last)) continue;
    pointer.at = { ...pointer.at, [axis]: moved };
    log.push(`move ${axis} ${end} of result ${pointers.indexOf(pointer)}`);
  }
  const wanted = [
    ...rows.flatMap((row, r) =>
      edited.has(row.id) && original.has(row) && !row.blank ? [place("S", r, 1)] : [],
    ),
    ...pointers.flatMap(({ at, was }, r) => (same(at, was) ? [] : [place("T", r, 1)])),
  ];
  // Below the last row that is left, nothing shows whether a blank one went as well. The range that
  // ended in it then reads as edited.
  const left = height.findLastIndex((row) => !row.blank && rows.includes(row));
  const clear = height.every((row, at) => at < left || !row.blank || rows.includes(row));
  const after = book(rows, cols, edited, pointers, linked);
  // What was done: lines deleted and inserted, cells filled in the new ones, and edits. The list of
  // links gained and lost a row with each that is not blank.
  const count = (lines: readonly Line[], which: (line: Line) => boolean) =>
    lines.filter(which).length;
  const newRows = count(rows, (row) => !original.has(row));
  const newCols = count(cols, (col) => !original.has(col));
  const goneRows = count(height, (row) => !rows.includes(row));
  const goneLinks = count(height, (row) => !row.blank && !rows.includes(row));
  const kept = count(rows, (row) => original.has(row) && !row.blank);
  const work =
    newRows * (1 + cols.length) +
    newRows * 3 +
    goneRows +
    goneLinks +
    newCols * (1 + kept) +
    (width - (cols.length - newCols)) +
    wanted.length;
  return { before, after, wanted, exact: clear && !mixed, work, log };
}

/** What the comparison says was done, counted the same way; a changed label counts for three. */
function workOf(changes: readonly CellChange[], after: Book) {
  const whole = changes.filter(({ kind }) => kind.endsWith("-added"));
  const isNew = (sheet: string, cell: BookCell) =>
    whole.some((line) => {
      const [now, at] = line.kind === "row-added" ? [cell.row, line.row] : [cell.col, line.col];
      return line.sheet === sheet && now === at;
    });
  const relabelled = changes.filter(
    ({ kind, before, after }) =>
      kind === "entered" && /^[HI]/.test(before?.text ?? "") && /^[HI]/.test(after?.text ?? ""),
  );
  return after.sheets.reduce(
    (sum, { name, cells }) => sum + cells.filter((cell) => isNew(name, cell)).length,
    changes.filter(({ kind }) => kind !== "calculated" && kind !== "moved").length +
      relabelled.filter(({ before }) => before!.formula === null).length * 2,
  );
}

it("lists every edit, whatever rows and columns came or went", { timeout: 60_000 }, () => {
  let edits = 0;
  let open = 0;
  // The last is one that once settled for an account dearer than what was done.
  for (const trial of [...Array.from({ length: 2_500 }, (_, at) => at + 1), 15_244]) {
    const { before, after, wanted, exact, work, log } = history(trial);
    const { changes } = compareWorkbooks(before, after);
    const entered = changes
      .filter((change) => change.kind === "entered")
      .map((change) => place(change.sheet, change.row, change.col));
    const what = `history ${trial}: ${log.join(", ")}`;
    // Where a file fits several histories, the comparison may give another that took no more work.
    if (exact) expect(entered.sort(), what).toEqual(wanted.sort());
    else if (entered.sort().join() !== wanted.sort().join()) {
      expect(workOf(changes, after), what).toBeLessThanOrEqual(work);
      open += 1;
    }
    // Whatever the account, a formula that reads differently is in the list.
    const [old, now] = [before, after].map((book) => book.sheets[1]!.cells);
    for (const [at, cell] of old!.entries())
      if (cell.formula !== now![at]!.formula)
        expect(changes, what).toContainEqual(
          expect.objectContaining({ sheet: "T", row: cell.row, col: cell.col }),
        );
    edits += wanted.length;
  }
  expect(edits).toBeGreaterThan(1_500);
  expect(open).toBeLessThan(150);
});
