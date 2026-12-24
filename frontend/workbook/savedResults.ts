import type JSZip from "jszip";
import { editCells, isSpreadsheetTag, readXml, type Edit } from "./sheetXml";

/** Shows the results a workbook was saved with, as the program that saved it does. */
export const AS_SAVED = { recalculate: "stale" } as const;

/**
 * Readies a workbook's sheets for the engine to show as saved. `shared` is how many pieces of text
 * the workbook shares already.
 *
 * The engine takes a blank text result, such as `=IF(A1="","",A1*2)` gives, for one that was never
 * saved, and one missing result has it calculate the whole workbook. It reads the same text as
 * saved when the cell takes it from the workbook's shared text, so the blank results go there.
 *
 * Excel writes a formula with nothing in it where a data table begins, and in the cells a volatile
 * array fills in. The engine would show it as `=`, so the cell keeps its result alone.
 */
export function savedSheets(shared: number) {
  const places = new Map<string, number>();
  return {
    ready: (sheet: string) =>
      /["']str["']|[<:]f[\s/>]/.test(sheet)
        ? editCells(sheet, ({ tag, type, formula, result }) => {
            const edits: Edit[] = [];
            if (formula && formula.type !== "shared" && formula.text.trim() === "")
              edits.push({ ...formula, text: "" });
            if (type !== "str" || !result || result.text.trim() !== "") return edits;
            const place = places.get(result.text) ?? shared + places.size;
            places.set(result.text, place);
            const cell = sheet.slice(tag.start, tag.end);
            const opening = sheet.slice(result.start, result.opening).replace(/\s*\/>$/, ">");
            const name = /^<([^\s>]+)/.exec(opening)![1];
            return [
              ...edits,
              { ...tag, text: cell.replace(/(\st\s*=\s*)(?:"str"|'str')/, '$1"s"') },
              { ...result, text: `${opening}${place}</${name}>` },
            ];
          })
        : sheet,
    /** Adds the blank results to the shared text, or starts one. */
    share: (archive: JSZip, path: string, xml: string) => {
      if (places.size === 0) return;
      const items = (prefix: string) =>
        [...places.keys()]
          .map((text) => Array.from(text, (space) => `&#${space.codePointAt(0)};`).join(""))
          .map(
            (text) =>
              `<${prefix}si><${prefix}t xml:space="preserve">${text}</${prefix}t></${prefix}si>`,
          )
          .join("");
      const end = [...xml.matchAll(/<\/((?:[\w.-]+:)?)sst\s*>/g)].at(-1);
      archive.file(
        path,
        shared > 0 && end
          ? xml.slice(0, end.index) + items(end[1]!) + xml.slice(end.index)
          : `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${items("")}</sst>`,
      );
    },
  };
}

function asksToCalculate(workbook: string) {
  let asks = false;
  readXml(workbook, {
    open: (tag) => {
      if (tag.local !== "calcPr" || !isSpreadsheetTag(tag)) return;
      const { fullCalcOnLoad, forceFullCalc } = tag.attributes;
      asks = [fullCalcOnLoad, forceFullCalc].some((ask) => /^(?:1|true)$/.test(ask?.value ?? ""));
    },
  });
  return asks;
}

/**
 * A workbook T3 prepared with its results alone, so that nothing in it can be calculated again. Null
 * when a result was not saved or the workbook asks to be calculated, as it already was on opening.
 */
export async function resultsOnly(bytes: ArrayBuffer): Promise<ArrayBuffer | null> {
  const { default: Zip } = await import("jszip");
  const archive = await Zip.loadAsync(bytes);
  if (asksToCalculate(await archive.file("xl/workbook.xml")!.async("string"))) return null;
  let saved = true;
  for (const file of archive.file(/\.xml$/i)) {
    const xml = await file.async("string");
    if (!xml.includes("sheetData")) continue;
    const results = editCells(xml, ({ formula, result }) => {
      if (!formula) return [];
      saved &&= Boolean(result?.text.trim());
      return [{ ...formula, text: "" }];
    });
    if (!saved) return null;
    archive.file(file.name, results);
  }
  return archive.generateAsync({ type: "arraybuffer", compression: "STORE" });
}
