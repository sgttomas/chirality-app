import { expect, it } from "vite-plus/test";
import { compareWorkbooks, type Book, type BookCell } from "./compare";

// Excel's behaviour modelled by identity: a reference holds the row itself, so its number follows
// whatever happens to the rows. Nothing here shares code with the comparison.
type Row = {
  id: number;
  label: string | null;
  b: number;
  c: number;
  edited: boolean;
  ref?: Row | null;
};
/** `was` follows the rows as if nobody had edited the reference. */
type Range = { from: Row; to: Row; was: Row };
type Model = {
  rows: Row[];
  total: Range;
  far: Range;
  first: Row;
  open: number;
  cross: { at: Row | null; was: Row | null }[];
};

let seed = 1;
const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
const int = (n: number) => Math.floor(random() * n);
const pick = <T>(list: T[]) => list[int(list.length)]!;
let ids = 0;
const newRow = (): Row => {
  const id = ++ids;
  return { id, label: `Item ${id}`, b: int(900) / 7, c: int(50), edited: false };
};

function build(model: Model): Book {
  const { rows } = model;
  const at = new Map(rows.map((row, index) => [row, index + 1]));
  const s: BookCell[] = [];
  const t: BookCell[] = [];
  const put = (
    cells: BookCell[],
    row: number,
    col: number,
    value: string | number,
    formula: string | null = null,
  ) => cells.push({ row: row - 1, col, text: String(value), value, formula });
  const sum = (list: Row[]) => list.reduce((all, row) => all + (row.label === null ? 0 : row.b), 0);
  const over = (range: Range) => sum(rows.slice(at.get(range.from)! - 1, at.get(range.to)!));
  rows.forEach((row, index) => {
    if (row.label === null) return;
    const line = index + 1;
    const target = row.ref === undefined ? row : row.ref;
    put(s, line, 0, row.label);
    put(s, line, 1, row.b);
    put(s, line, 2, row.c);
    put(
      s,
      line,
      3,
      target ? target.b * row.c : "#REF!",
      `${target ? `B${at.get(target)}` : "#REF!"}*C${line}`,
    );
  });
  const end = rows.length + 3;
  put(s, end, 0, "Total");
  put(s, end, 1, over(model.total), `SUM(B${at.get(model.total.from)}:B${at.get(model.total.to)})`);
  put(t, 1, 0, over(model.far), `SUM(S!$B$${at.get(model.far.from)}:$B$${at.get(model.far.to)})`);
  put(
    t,
    2,
    0,
    sum(rows.slice(at.get(model.first)! - 1)) + over(model.total),
    `SUM(S!B${at.get(model.first)}:B${model.open})`,
  );
  model.cross.forEach((cross, index) =>
    put(
      t,
      3 + index,
      0,
      cross.at ? cross.at.b : "#REF!",
      cross.at ? `S!B${at.get(cross.at)}` : "S!#REF!",
    ),
  );
  return {
    sheets: [
      { id: "1", name: "S", cells: s },
      { id: "2", name: "T", cells: t },
    ],
    names: [],
  };
}

const place = (sheet: string, row: number, col: number) => `${sheet}!${row},${col}`;

/** Changes a sheet the way a person might, and says which cells they edited. */
function history(trial: number) {
  seed = trial * 7919;
  ids = 0;
  let blank = false;
  const rows = Array.from({ length: 6 + int(14) }, () => {
    const row = newRow();
    // Not two blank rows together: which of them went would make no difference to the file.
    if (random() < 0.08 && !blank) row.label = null;
    blank = row.label === null;
    return row;
  });
  const filled = () => rows.filter((row) => row.label !== null);
  for (const row of filled()) if (random() < 0.2) row.ref = pick(filled());
  const range = (): Range => {
    const [a, b] = [int(rows.length), int(rows.length)].sort((x, y) => x - y);
    return { from: rows[a!]!, to: rows[b!]!, was: rows[b!]! };
  };
  const model: Model = {
    rows,
    total: range(),
    far: range(),
    first: rows[0]!,
    open: 200,
    cross: Array.from({ length: 3 }, () => {
      const at = pick(filled());
      return { at, was: at };
    }),
  };
  const before = build(model);
  const original = new Set(rows);
  const log: string[] = [];
  const insert = (index: number) => {
    const row = newRow();
    rows.splice(index, 0, row);
    model.open += 1;
    log.push(`insert ${row.label} at ${index + 1}`);
  };
  const remove = (index: number) => {
    const out = rows[index]!;
    const ranges = [model.total, model.far];
    if (rows.length < 5 || ranges.some((r) => r.from === out && (r.to === out || r.was === out)))
      return;
    for (const r of ranges) {
      if (r.from === out) r.from = rows[index + 1]!;
      if (r.to === out) r.to = rows[index - 1]!;
      if (r.was === out) r.was = rows[index - 1]!;
    }
    if (model.first === out) model.first = rows[index + 1]!;
    for (const row of rows) if (row.ref === out && row !== out) row.ref = null;
    for (const cross of model.cross) {
      if (cross.at === out) cross.at = null;
      if (cross.was === out) cross.was = null;
    }
    rows.splice(index, 1);
    model.open -= 1;
    log.push(`remove ${out.label} at ${index + 1}`);
  };
  const structure = trial % 2 === 0 ? insert : remove;
  for (let step = 1 + int(4); step > 0; step -= 1) {
    const what = random();
    if (what < 0.4) structure(int(rows.length));
    else if (what < 0.7) {
      const row = pick(filled());
      row.b += 1.25;
      row.edited = true;
      log.push(`edit ${row.label}`);
    } else if (what < 0.85) {
      const row = pick(filled());
      pick(model.cross).at = row;
      log.push(`point at ${row.label}`);
    } else {
      const r = pick([model.total, model.far]);
      const next = rows[rows.indexOf(r.to) + 1];
      if (next) r.to = next;
      log.push("stretch a range");
    }
  }
  const edited = [
    ...rows.flatMap((row, index) =>
      row.edited && original.has(row) ? [place("S", index, 1)] : [],
    ),
    ...(model.total.to === model.total.was ? [] : [place("S", rows.length + 2, 1)]),
    ...(model.far.to === model.far.was ? [] : [place("T", 0, 0)]),
    ...model.cross.flatMap(({ at, was }, index) => (at === was ? [] : [place("T", 2 + index, 0)])),
  ];
  return { before, after: build(model), edited, log };
}

// Rows inserted and removed in the same place can also read as rows rewritten, so each history
// does one or the other.
it("finds every edit, and no other, whatever rows came or went around it", () => {
  let edits = 0;
  for (let trial = 1; trial <= 3_000; trial += 1) {
    const { before, after, edited, log } = history(trial);
    const entered = compareWorkbooks(before, after)
      .changes.filter((change) => change.kind === "entered")
      .map((change) => place(change.sheet, change.row, change.col));
    expect(entered.sort(), `history ${trial}: ${log.join(", ")}`).toEqual(edited.sort());
    edits += edited.length;
  }
  expect(edits).toBeGreaterThan(2_000);
});
