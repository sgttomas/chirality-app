import { openWorkbook } from "@betteroffice/xlsx";
import { changeAddress, compareWorkbooks } from "./compare";
import { readBook } from "./readBook";
import { AS_SAVED } from "./savedResults";
import { writeBook, type Cells } from "./testBooks";

/** What the comparison tests share: small workbooks written out, read back and compared. */
export const open = (bytes: ArrayBuffer) => readBook(openWorkbook(new Uint8Array(bytes), AS_SAVED));

const side = (cell: { readonly formula: string | null; readonly text: string } | null) =>
  cell === null ? "nothing" : `${cell.formula ? `${cell.formula} ` : ""}${cell.text}`;
/** Each change as a line, such as `entered Basis!B4 90 > 155`. */
export const list = (result: ReturnType<typeof compareWorkbooks>) =>
  result.changes.map(
    (change) =>
      `${change.kind} ${change.sheet}!${changeAddress(change)} ${side(change.before)} > ${side(change.after)}`,
  );

type Sheets = Readonly<Record<string, Cells>>;
type Names = Readonly<Record<string, string>>;
export const books = async (
  before: Sheets,
  after: Sheets,
  names: readonly [Names, Names] = [{}, {}],
) =>
  compareWorkbooks(
    open(await writeBook(before, { names: names[0] })),
    open(await writeBook(after, { names: names[1] })),
  );
export const f = (formula: string, array?: string) => (array ? { formula, array } : { formula });
/** `B3` down, one value a row, each beside its name. */
export const column = (values: readonly number[], from = 3): Cells =>
  Object.fromEntries(
    values.flatMap((value, at) => [
      [`A${from + at}`, `Item ${value}`],
      [`B${from + at}`, value],
    ]),
  );
