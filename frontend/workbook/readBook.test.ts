import { initWasm } from "@betteroffice/xlsx";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { compareWorkbooks } from "./compare";
import { writeBook, type Cells } from "./testBooks";
import { books, f, list, open } from "./testChanges";

// Whether everything a workbook holds reaches the comparison.

beforeAll(() => initWasm());

describe("an error", () => {
  it("is told from words that read like it", async () => {
    const basis = (cell: Cells[string]) => ({ Basis: { A1: cell, B1: f("ISNA(A1)") } });
    const result = await books(basis({ error: "#N/A" }), basis("#N/A"));
    expect(list(result)).toEqual([
      'entered Basis!A1 #N/A > "#N/A"',
      "calculated Basis!B1 =ISNA(A1) TRUE > =ISNA(A1) FALSE",
    ]);
  });
  it("is told from them as a result too", async () => {
    const basis = (given: number) => ({
      Basis: { A1: given, A2: f('IF(A1,"#N/A",NA())') },
    });
    expect(list(await books(basis(0), basis(1)))).toEqual([
      "entered Basis!A1 0 > 1",
      expect.stringMatching(/^calculated Basis!A2 .* #N\/A > .* "#N\/A"$/),
    ]);
  });
});

it("does not name a cell by an error beside it", async () => {
  const basis = (rate: number) => ({ S: { A1: "Rate", B1: { error: "#N/A" }, C1: rate } });
  const { changes } = await books(basis(1), basis(2));
  expect(changes).toMatchObject([{ label: "Rate", row: 0, col: 2 }]);
});

it("keeps the empty results of an array formula", async () => {
  const book = (middle: number) => ({
    S: { A1: 1, A2: middle, A3: 1, B1: f('IF(A1:A3=0,"",A1:A3*2)', "B1:B3") },
  });
  expect(list(await books(book(1), book(0)))).toEqual([
    "entered S!A2 1 > 0",
    "calculated S!B2 2 > ",
  ]);
});

it("tells a sheet called #REF from one that was deleted", async () => {
  const book = (cell: string) => ({ "#REF": { A1: 10, A2: 10 }, Basis: { A1: f(cell) } });
  expect(list(await books(book("'#REF'!A1"), book("'#REF'!A2")))).toEqual([
    "entered Basis!A1 ='#REF'!A1 10 > ='#REF'!A2 10",
  ]);
});

describe("the cells of a sheet", () => {
  it("are read however far apart they are", async () => {
    const marks = Array.from({ length: 120 }, (_, at): [string, number] => [`A${at * 50 + 1}`, 1]);
    const cells = (last: number): Cells => ({ ...Object.fromEntries(marks), ALL6000: last });
    const result = await books({ S: cells(42) }, { S: cells(43) });
    expect(list(result)).toEqual(["entered S!ALL6000 42 > 43"]);
  });
  it("are each read once when they do not fit in one go", { timeout: 60_000 }, async () => {
    const note = (at: number) => `${at} ${"long ".repeat(40)}`;
    const cells = (last: string): Cells => ({
      ...Object.fromEntries(Array.from({ length: 30_000 }, (_, at) => [`A${at + 1}`, note(at)])),
      A30001: last,
    });
    const [old, now] = [cells("first"), cells("second")].map((S) => writeBook({ S }));
    const [before, after] = [open(await old!), open(await now!)];
    expect(list(compareWorkbooks(before, after))).toEqual(["entered S!A30001 first > second"]);
    expect(before.sheets[0]!.cells.map(({ row }) => row)).toEqual(
      Array.from({ length: 30_001 }, (_, row) => row),
    );
  });
  it("are each read once when a single row does not", { timeout: 60_000 }, async () => {
    const row = (at: number) =>
      [..."ABCDEFGHIJKLMNOPQRS"].flatMap((first) =>
        [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((next): [string, Cells[string]] => [
          `${first}${next}${at}`,
          f('REPT("a",25000)'),
        ]),
      );
    const { sheets } = open(await writeBook({ S: Object.fromEntries([...row(1), ...row(2)]) }));
    expect(sheets[0]!.cells.map(({ row, col }) => row * 494 + col - 26)).toEqual(
      Array.from({ length: 988 }, (_, at) => at),
    );
  });
});

describe("a hidden name", () => {
  const book = async (name: string, cell: string) =>
    open(
      await writeBook({ S: { A1: 5, A2: 5 } }, { names: { [name]: `S!${cell}` }, hideNames: true }),
    );
  it.each(["Rate", "_XLoad"])("such as %s is listed when it points elsewhere", async (name) => {
    const { names } = compareWorkbooks(await book(name, "$A$1"), await book(name, "$A$2"));
    expect(names).toEqual([{ name, before: "S!$A$1", after: "S!$A$2" }]);
  });
  it("is left out when Excel keeps it for itself", async () => {
    const name = "_xlnm.Print_Area";
    const { names } = compareWorkbooks(await book(name, "$A$1"), await book(name, "$A$2"));
    expect(names).toEqual([]);
  });
});
