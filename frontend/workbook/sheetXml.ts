import { SaxesParser, type SaxesTagNS } from "saxes";

/** Part of a text, from its start to just before its end. */
interface Span {
  readonly start: number;
  readonly end: number;
}
/** An element, and where its opening tag ends. */
interface Element extends Span {
  readonly opening: number;
}
export interface SavedCell {
  readonly tag: Span;
  /** The kind of result, such as `str` for text. */
  readonly type: string | undefined;
  readonly formula: (Element & { readonly type: string | undefined }) | null;
  readonly result: (Element & { readonly text: string }) | null;
}
export interface Edit extends Span {
  readonly text: string;
}
type Building<T> = { -readonly [K in keyof T]: T[K] };

const SPREADSHEET = new Set([
  "",
  "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  "http://purl.oclc.org/ooxml/spreadsheetml/main",
]);
export const isSpreadsheetTag = (tag: SaxesTagNS) => SPREADSHEET.has(tag.uri);

/** Reads a document whole. `opened` is where the tag being read begins. */
export function readXml(
  xml: string,
  on: {
    readonly open: (tag: SaxesTagNS, depth: number, at: Span) => void;
    readonly text?: (text: string) => void;
    readonly close?: (tag: SaxesTagNS, depth: number, end: number) => void;
  },
) {
  const parser = new SaxesParser({ xmlns: true });
  let depth = 0;
  parser.on("opentag", (tag) => {
    depth += 1;
    const end = parser.position;
    on.open(tag, depth, { start: xml.lastIndexOf("<", end - 1), end });
  });
  parser.on("text", (text) => on.text?.(text));
  parser.on("cdata", (text) => on.text?.(text));
  parser.on("closetag", (tag) => {
    on.close?.(tag, depth, parser.position);
    depth -= 1;
  });
  parser.write(xml).close();
}

/** The sheet with the edits each of its cells asks for. */
export function editCells(sheet: string, edit: (cell: SavedCell) => readonly Edit[]): string {
  const edits: Edit[] = [];
  let cell: Building<SavedCell> | null = null;
  let part: Building<Element> | null = null;
  let result: Building<NonNullable<SavedCell["result"]>> | null = null;
  readXml(sheet, {
    open: (tag, depth, { start, end }) => {
      if (!isSpreadsheetTag(tag)) return;
      const type = tag.attributes.t?.value;
      if (depth === 4 && tag.local === "c")
        cell = { tag: { start, end }, type, formula: null, result: null };
      if (depth !== 5 || !cell) return;
      const element = { start, opening: end, end };
      if (tag.local === "f") part = cell.formula = Object.assign(element, { type });
      if (tag.local === "v") part = cell.result = result = Object.assign(element, { text: "" });
    },
    text: (text) => {
      if (result) result.text += text;
    },
    close: (_, depth, end) => {
      if (depth === 5) {
        if (part) part.end = end;
        part = result = null;
      }
      if (depth !== 4 || !cell) return;
      edits.push(...edit(cell));
      cell = null;
    },
  });
  if (edits.length === 0) return sheet;
  const kept: string[] = [];
  let at = 0;
  for (const { start, end, text } of edits.sort((a, b) => a.start - b.start)) {
    kept.push(sheet.slice(at, start), text);
    at = end;
  }
  return kept.join("") + sheet.slice(at);
}
