import type JSZip from "jszip";

/** Shows the results a workbook was saved with, as the program that saved it does. */
export const AS_SAVED = { recalculate: "stale" } as const;

// The engine takes a blank text result, such as `=IF(A1="","",A1*2)` gives, for one that was never
// saved, and one missing result has it calculate the whole workbook. It reads the same text as
// saved when the cell takes it from the workbook's shared text, so the blank results go there.

const ATTRIBUTES = `(?:[^"'<>]|"[^"]*"|'[^']*')*`;
const TEXT_TYPE = `\\st\\s*=\\s*(?:"str"|'str')`;
/** A cell with a text result, its formula unless an array fills it in, and the text. */
const TEXT_RESULT = new RegExp(
  `<((?:[\\w.-]+:)?)c(?=${ATTRIBUTES}${TEXT_TYPE})(\\s${ATTRIBUTES})>` +
    `(\\s*(?:<\\1f\\b${ATTRIBUTES}(?:/>|>[^<]*</\\1f\\s*>)\\s*)?)` +
    `(?:<\\1v\\b${ATTRIBUTES}(?:/>|>([^<]*)</\\1v\\s*>)\\s*)?</\\1c\\s*>`,
  "g",
);
const isBlank = (xml: string) =>
  xml
    .replace(/&#(?:x([\da-f]+)|(\d+));/gi, (_, hex?: string, decimal?: string) =>
      String.fromCodePoint(hex ? Number.parseInt(hex, 16) : Number(decimal)),
    )
    .trim() === "";

/** Collects the blank results of a workbook that already shares `shared` pieces of text. */
export function blankResults(shared: number) {
  const places = new Map<string, number>();
  return {
    /** The sheet with each blank result read from the shared text. */
    keep: (sheet: string) =>
      sheet.replace(
        TEXT_RESULT,
        (cell, prefix: string, attributes: string, formula: string, result = "") => {
          if (!isBlank(result)) return cell;
          const place = places.get(result) ?? shared + places.size;
          places.set(result, place);
          const opening = `<${prefix}c${attributes.replace(new RegExp(TEXT_TYPE), ' t="s"')}>`;
          return `${opening}${formula}<${prefix}v>${place}</${prefix}v></${prefix}c>`;
        },
      ),
    /** Adds them to the shared text, or starts one. */
    share: (archive: JSZip, path: string, xml: string) => {
      if (places.size === 0) return;
      const items = (prefix: string) =>
        [...places.keys()]
          .map(
            (text) =>
              `<${prefix}si><${prefix}t xml:space="preserve">${text}</${prefix}t></${prefix}si>`,
          )
          .join("");
      archive.file(
        path,
        shared === 0
          ? `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${items("")}</sst>`
          : xml.replace(/<\/((?:[\w.-]+:)?)sst\s*>/, (end, prefix: string) => items(prefix) + end),
      );
    },
  };
}

const FORMULA = new RegExp(
  `(<((?:[\\w.-]+:)?)c\\s${ATTRIBUTES}>)\\s*<\\2f\\b${ATTRIBUTES}(?:/>|>[^<]*</\\2f\\s*>)` +
    `(\\s*<\\2v\\b${ATTRIBUTES}>[^<])?`,
  "g",
);
const CALCULATES =
  /<(?:[\w.-]+:)?calcPr\b[^>]*\s(?:fullCalcOnLoad|forceFullCalc)\s*=\s*["'](?:1|true)["']/;

/**
 * A workbook T3 prepared with its results alone, so that nothing in it can be calculated again. Null
 * when a result was not saved or the workbook asks to be calculated, as it already was on opening.
 */
export async function resultsOnly(bytes: ArrayBuffer): Promise<ArrayBuffer | null> {
  const { default: Zip } = await import("jszip");
  const archive = await Zip.loadAsync(bytes);
  let saved = true;
  for (const file of archive.file(/\.xml$/i)) {
    const xml = await file.async("string");
    if (CALCULATES.test(xml)) return null;
    if (!/<(?:[\w.-]+:)?sheetData\b/.test(xml)) continue;
    const results = xml.replace(FORMULA, (_, cell: string, _prefix: string, result?: string) => {
      saved &&= result !== undefined;
      return cell + (result ?? "");
    });
    if (!saved) return null;
    archive.file(file.name, results);
  }
  return archive.generateAsync({ type: "arraybuffer", compression: "STORE" });
}
