import JSZip from "jszip";

// Workbooks for the tests, written part by part so that nothing under test had a hand in them.
// Formulas carry no saved result. A row or column that is added moves the references around it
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
  /** Saved with a result that no longer follows from the inputs, as manual calculation leaves it. */
  readonly staleResult?: boolean;
}

type Cell =
  | string
  | number
  | { readonly formula: string; readonly style?: number; readonly saved?: number | undefined };
type Rows = readonly (readonly [row: number, cells: Readonly<Record<string, Cell>>])[];

const NS = "http://schemas.openxmlformats.org";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

function cellXml(address: string, cell: Cell): string {
  if (typeof cell === "number") return `<c r="${address}"><v>${cell}</v></c>`;
  if (typeof cell === "string")
    return `<c r="${address}" t="inlineStr"><is><t>${escape(cell)}</t></is></c>`;
  return `<c r="${address}" s="${cell.style ?? 0}"><f>${escape(cell.formula)}</f>${cell.saved === undefined ? "" : `<v>${cell.saved}</v>`}</c>`;
}
const sheetXml = (rows: Rows, merges: readonly string[]) =>
  `${HEAD}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetData>${rows
    .map(
      ([row, cells]) =>
        `<row r="${row}">${Object.entries(cells)
          .map(([column, cell]) => cellXml(`${column}${row}`, cell))
          .join("")}</row>`,
    )
    .join("")}</sheetData><mergeCells count="${merges.length}">${merges
    .map((range) => `<mergeCell ref="${range}"/>`)
    .join("")}</mergeCells></worksheet>`;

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
  const basis: Rows = [
    [1, { A: "Pump station" }],
    [3, { A: "Input", B: "Value", C: "Unit" }],
    [4, { A: "Peak flow", B: edit.flow ?? 90, C: "m³/h" }],
    [5, { A: "Flow per pump", B: 50, C: "m³/h" }],
    [6, { A: "Standby pump", B: "Yes" }],
    [8, { A: "Results" }],
    [
      9,
      {
        A: "Duty pumps",
        B: { formula: "ROUNDUP(B4/B5,0)", saved: edit.staleResult ? 7 : undefined },
      },
    ],
    [
      10,
      {
        A: "Connected load",
        B: {
          formula: `SUM(${loads}!${load}4:${load}${last})`,
          style: edit.moreDecimals ? 2 : 1,
        },
        C: "kW",
      },
    ],
  ];
  const list: Rows = [
    [1, { A: "Electrical loads" }],
    [
      3,
      {
        A: "ID",
        B: "Item",
        C: "Rated kW",
        D: "Load factor",
        ...(edit.addedColumn ? { E: "Phases" } : {}),
        [quantity]: "Quantity",
        [load]: "Load kW",
      },
    ],
    ...items.map(([id, item, rated, factor, count], index) => {
      const row = 4 + index;
      const formula = `C${row}*D${row}*${quantity}${row}${edit.allowance && id === "L04" ? "*1.1" : ""}`;
      return [
        row,
        {
          A: id,
          B: item,
          C: rated,
          D: factor,
          ...(edit.addedColumn ? { E: 3 } : {}),
          [quantity]: count,
          [load]: edit.typedOver && id === "L03" ? 4.4 : { formula, style: 1 },
        },
      ] as const;
    }),
    [last + 2, { A: "Total", [load]: { formula: `SUM(${load}4:${load}${last})`, style: 1 } }],
  ];
  const zip = new JSZip();
  const types = `${NS}/package/2006/content-types`;
  const kind = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const part = (path: string, type: string) =>
    `<Override PartName="/xl/${path}.xml" ContentType="${kind}.${type}+xml"/>`;
  const relation = (id: number, type: string, target: string) =>
    `<Relationship Id="rId${id}" Type="${NS}/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
  const relations = (...items: string[]) =>
    `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships">${items.join("")}</Relationships>`;
  zip.file(
    "[Content_Types].xml",
    `${HEAD}<Types xmlns="${types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part("workbook", "sheet.main")}${part("styles", "styles")}${part("worksheets/sheet1", "worksheet")}${part("worksheets/sheet2", "worksheet")}</Types>`,
  );
  zip.file("_rels/.rels", relations(relation(1, "officeDocument", "xl/workbook.xml")));
  zip.file(
    "xl/_rels/workbook.xml.rels",
    relations(
      relation(1, "worksheet", "worksheets/sheet1.xml"),
      relation(2, "worksheet", "worksheets/sheet2.xml"),
      relation(3, "styles", "styles.xml"),
    ),
  );
  zip.file(
    "xl/workbook.xml",
    `${HEAD}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="Basis" sheetId="1" r:id="rId1"/><sheet name="${name}" sheetId="2" r:id="rId2"/></sheets></workbook>`,
  );
  const format = (id: number) =>
    `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`;
  zip.file(
    "xl/styles.xml",
    `${HEAD}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.0"/><numFmt numFmtId="165" formatCode="0.000"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3">${format(0)}${format(164)}${format(165)}</cellXfs></styleSheet>`,
  );
  zip.file("xl/worksheets/sheet1.xml", sheetXml(basis, ["A1:C1", "A8:C8"]));
  zip.file("xl/worksheets/sheet2.xml", sheetXml(list, [`A1:${load}1`]));
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}
