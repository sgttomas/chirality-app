import JSZip from "jszip";

// Workbooks for the tests, written part by part so that nothing under test had a hand in them.
// Formulas carry no saved result unless given one. A row or column that is added moves the references around it
// here, as Excel does when it inserts one.

export interface Edit {
  readonly flow?: number;
  /** L03's formula replaced by the number it gave. */
  readonly typedOver?: boolean;
  /** An allowance added to L04's formula. */
  readonly allowance?: boolean;
  readonly addedRow?: boolean;
  readonly addedColumn?: boolean;
  readonly loadsName?: string;
  /** Another number format on the result, and nothing else. */
  readonly moreDecimals?: boolean;
  /** When the workbook says it was saved. */
  readonly saved?: string;
}

export type Cell =
  | string
  | number
  /** An error typed in or pasted, such as `#N/A`. */
  | { readonly error: string }
  | {
      readonly formula: string;
      readonly style?: number;
      /** The result it was saved with. */
      readonly saved?: number | string | boolean;
      /** The cells an array formula fills. */
      readonly array?: string;
    };
/** Cells by address, such as `B4`. */
export type Cells = Readonly<Record<string, Cell>>;

const NS = "http://schemas.openxmlformats.org";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

function cellXml(address: string, cell: Cell): string {
  if (typeof cell === "number") return `<c r="${address}"><v>${cell}</v></c>`;
  if (typeof cell === "string")
    return `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${escape(cell)}</t></is></c>`;
  if ("error" in cell) return `<c r="${address}" t="e"><v>${cell.error}</v></c>`;
  const array = cell.array ? ` t="array" ref="${cell.array}"` : "";
  const { saved } = cell;
  const type = { string: ' t="str"', boolean: ' t="b"' }[typeof saved as string] ?? "";
  const text = String(typeof saved === "boolean" ? Number(saved) : saved);
  const result = saved === undefined ? "" : `<v>${escape(text)}</v>`;
  return `<c r="${address}" s="${cell.style ?? 0}"${type}><f${array}>${escape(cell.formula)}</f>${result}</c>`;
}

function sheetXml(cells: Cells, merges: readonly string[]) {
  const rows = new Map<number, [column: string, xml: string][]>();
  for (const [address, cell] of Object.entries(cells)) {
    const [, column, row] = /^([A-Z]+)(\d+)$/.exec(address)!;
    const list = rows.get(Number(row)) ?? [];
    list.push([column!, cellXml(address, cell)]);
    rows.set(Number(row), list);
  }
  const across = (a: string, b: string) => a.length - b.length || (a < b ? -1 : 1);
  const data = [...rows]
    .sort(([a], [b]) => a - b)
    .map(
      ([row, list]) =>
        `<row r="${row}">${list
          .sort(([a], [b]) => across(a, b))
          .map(([, xml]) => xml)
          .join("")}</row>`,
    )
    .join("");
  const merged = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((range) => `<mergeCell ref="${range}"/>`).join("")}</mergeCells>`
    : "";
  return `${HEAD}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetData>${data}</sheetData>${merged}</worksheet>`;
}

/** A workbook of these sheets, in order. */
export async function writeBook(
  sheets: Readonly<Record<string, Cells>>,
  extra: {
    readonly names?: Readonly<Record<string, string>>;
    readonly hideNames?: boolean;
    /** When the workbook says it was saved. */
    readonly saved?: string | undefined;
    readonly merges?: Readonly<Record<string, readonly string[]>>;
  } = {},
): Promise<ArrayBuffer> {
  const zip = new JSZip();
  const list = Object.entries(sheets);
  const kind = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const part = (path: string, type: string) =>
    `<Override PartName="/xl/${path}.xml" ContentType="${kind}.${type}+xml"/>`;
  const relation = (id: string, type: string, target: string) =>
    `<Relationship Id="${id}" Type="${NS}/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
  const relations = (items: readonly string[]) =>
    `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships">${items.join("")}</Relationships>`;
  zip.file(
    "[Content_Types].xml",
    `${HEAD}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part("workbook", "sheet.main")}${part("styles", "styles")}${list.map((_, at) => part(`worksheets/sheet${at + 1}`, "worksheet")).join("")}</Types>`,
  );
  zip.file("_rels/.rels", relations([relation("rId1", "officeDocument", "xl/workbook.xml")]));
  zip.file(
    "xl/_rels/workbook.xml.rels",
    relations([
      relation("styles", "styles", "styles.xml"),
      ...list.map((_, at) => relation(`s${at + 1}`, "worksheet", `worksheets/sheet${at + 1}.xml`)),
    ]),
  );
  const names = Object.entries(extra.names ?? {});
  zip.file(
    "xl/workbook.xml",
    `${HEAD}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${list
      .map(([name], at) => `<sheet name="${escape(name)}" sheetId="${at + 1}" r:id="s${at + 1}"/>`)
      .join("")}</sheets>${
      names.length
        ? `<definedNames>${names.map(([name, to]) => `<definedName name="${name}"${extra.hideNames ? ' hidden="1"' : ""}>${escape(to)}</definedName>`).join("")}</definedNames>`
        : ""
    }</workbook>`,
  );
  const format = (id: number) =>
    `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`;
  zip.file(
    "xl/styles.xml",
    `${HEAD}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.0"/><numFmt numFmtId="165" formatCode="0.000"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3">${format(0)}${format(164)}${format(165)}</cellXfs></styleSheet>`,
  );
  if (extra.saved)
    zip.file(
      "docProps/core.xml",
      `${HEAD}<cp:coreProperties xmlns:cp="${NS}/package/2006/metadata/core-properties" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dcterms:created xsi:type="dcterms:W3CDTF">2020-01-01T00:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${extra.saved}</dcterms:modified></cp:coreProperties>`,
    );
  for (const [at, [name, cells]] of list.entries())
    zip.file(`xl/worksheets/sheet${at + 1}.xml`, sheetXml(cells, extra.merges?.[name] ?? []));
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

/** Pumps for a flow, and the electrical load they add up to. */
export async function pumpStation(edit: Edit = {}): Promise<ArrayBuffer> {
  const name = edit.loadsName ?? "Loads";
  const loads = /^\w+$/.test(name) ? name : `'${name}'`;
  const [quantity, load] = edit.addedColumn ? ["F", "G"] : ["E", "F"];
  const items: (readonly [string, string, number, number, Cell])[] = [
    ["L01", "Duty pump", 15, 0.8, { formula: "Basis!$B$9" }],
    ["L02", "Standby pump", 15, 0, { formula: 'IF(Basis!$B$6="Yes",1,0)' }],
    ["L03", "Vent fan", 2.2, 1, 2],
    ["L04", "Sump pump", 1.5, 0.6, 1],
    ["L05", "Lighting", 1.2, 1, 1],
  ];
  if (edit.addedRow) items.splice(3, 0, ["L06", "Trace heating", 2.5, 1, 1]);
  const last = 3 + items.length;
  const basis: Cells = {
    A1: "Pump station",
    ...{ A3: "Input", B3: "Value", C3: "Unit" },
    ...{ A4: "Peak flow", B4: edit.flow ?? 90, C4: "m³/h" },
    ...{ A5: "Flow per pump", B5: 50, C5: "m³/h" },
    ...{ A6: "Standby pump", B6: "Yes" },
    A8: "Results",
    A9: "Duty pumps",
    B9: { formula: "ROUNDUP(B4/B5,0)" },
    A10: "Connected load",
    B10: {
      formula: `SUM(${loads}!${load}4:${load}${last})`,
      style: edit.moreDecimals ? 2 : 1,
    },
    C10: "kW",
  };
  const list: Record<string, Cell> = {
    A1: "Electrical loads",
    ...{ A3: "ID", B3: "Item", C3: "Rated kW", D3: "Load factor" },
    ...(edit.addedColumn ? { E3: "Phases" } : {}),
    [`${quantity}3`]: "Quantity",
    [`${load}3`]: "Load kW",
    [`A${last + 2}`]: "Total",
    [`${load}${last + 2}`]: { formula: `SUM(${load}4:${load}${last})`, style: 1 },
  };
  for (const [index, [id, item, rated, factor, count]] of items.entries()) {
    const row = 4 + index;
    const formula = `C${row}*D${row}*${quantity}${row}${edit.allowance && id === "L04" ? "*1.1" : ""}`;
    Object.assign(list, { [`A${row}`]: id, [`B${row}`]: item, [`C${row}`]: rated });
    Object.assign(list, { [`D${row}`]: factor, [`${quantity}${row}`]: count });
    if (edit.addedColumn) list[`E${row}`] = 3;
    list[`${load}${row}`] = edit.typedOver && id === "L03" ? 4.4 : { formula, style: 1 };
  }
  return writeBook(
    { Basis: basis, [name]: list },
    { merges: { Basis: ["A1:C1", "A8:C8"], [name]: [`A1:${load}1`] }, saved: edit.saved },
  );
}
