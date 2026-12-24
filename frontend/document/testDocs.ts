/* oxlint-disable t3code/no-untranslated-copy -- Synthetic document fixture text, not interface copy. */
// Programmatic PDF-1.4 and OOXML (.docx) generators for tests; no binary fixtures live in git.

const encoder = new TextEncoder();

function escapePdfString(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export interface PdfPageSpec {
  readonly width?: number;
  readonly height?: number;
  readonly lines?: readonly string[];
  /** Raw PDF content-stream commands placed inside `BT ... ET` or graphics operators. */
  readonly raw?: string;
}

/** Builds a minimal PDF-1.4 buffer with optional multi-page text, tables, hyphens and image-only pages. */
export function makePdf(pages: readonly PdfPageSpec[]): ArrayBuffer {
  const font1 = 3 + pages.length * 2;
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 2} 0 R`).join(" ")}] >>`,
    ...pages.flatMap((spec, i) => {
      const width = spec.width ?? 612;
      const height = spec.height ?? 792;
      let stream = spec.raw ?? "";
      if (!spec.raw && spec.lines && spec.lines.length > 0) {
        const commands = ["BT /F1 12 Tf 48 " + (height - 60) + " Td 16 TL"];
        spec.lines.forEach((line, index) => {
          const escaped = escapePdfString(line);
          commands.push(index === 0 ? `(${escaped}) Tj` : `T* (${escaped}) Tj`);
        });
        commands.push("ET");
        stream = commands.join("\n");
      }
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 ${font1} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`,
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      ];
    }),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [i, obj] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = encoder.encode(pdf);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

/** Builds a scanned-looking image-only PDF page with no text operators at all. */
export function makeScannedPdf(): ArrayBuffer {
  return makePdf([
    {
      width: 612,
      height: 792,
      raw: "q 0.9 0.9 0.9 rg 48 600 516 140 re f Q",
    },
  ]);
}

/** Builds a PDF whose two-column content stream alternates left/right rows at the same baseline. */
export function makeInterleavedTwoColumnPdf(): ArrayBuffer {
  const raw = [
    "BT",
    "/F1 12 Tf",
    "1 0 0 1 48 730 Tm (4.1 Minimum wall thickness) Tj",
    "1 0 0 1 320 730 Tm (4.2 Hydrostatic test pressure) Tj",
    "1 0 0 1 48 712 Tm (Shall be at least 3.91 mm.) Tj",
    "1 0 0 1 320 712 Tm (Hold at 1.5x design pressure.) Tj",
    "ET",
  ].join("\n");
  return makePdf([{ raw }]);
}

/** Builds a PDF with line-end hyphens (including WinAnsi soft hyphen octal 255) and a table. */
export function makeSpecPdf(): ArrayBuffer {
  const raw = [
    "BT",
    "/F1 12 Tf",
    "48 732 Td 16 TL",
    "(4.1 Design temperature) Tj",
    "T* (The maximum operating tem-) Tj",
    "T* (perature shall not exceed 180 C.) Tj",
    "T* (Install a redundant pressure-) Tj",
    "T* (relief valve for uniform distri\\255) Tj",
    "T* (bution across both beds.) Tj",
    "ET",
    "BT",
    "/F1 11 Tf",
    "1 0 0 1 48 610 Tm (NPS) Tj",
    "1 0 0 1 120 610 Tm (OD mm) Tj",
    "1 0 0 1 200 610 Tm (Max kPa) Tj",
    "1 0 0 1 48 594 Tm (DN 50) Tj",
    "1 0 0 1 120 594 Tm (60.3) Tj",
    "1 0 0 1 200 594 Tm (1520) Tj",
    "ET",
  ].join("\n");
  return makePdf([{ raw }]);
}

/** Builds a multi-page PDF with distinct marker phrases on each page. */
export function makeMultiPagePdf(pageCount: number, repeatLines = 3): ArrayBuffer {
  return makePdf(
    Array.from({ length: pageCount }, (_, i) => ({
      height: 792,
      lines: [
        `PAGE-${i + 1}-START Clause ${i + 1}.1 requirement`,
        ...Array.from({ length: repeatLines }, (_, j) => `Page ${i + 1} line ${j + 2} specification text.`),
        `PAGE-${i + 1}-END End of clause ${i + 1}.`,
      ],
    })),
  );
}

// CRC-32 for uncompressed ZIP entries in synthetic `.docx` files.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function writeZip(files: ReadonlyArray<readonly [string, string]>): ArrayBuffer {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + eocd.length);
  let pos = 0;
  for (const part of [...locals, ...centrals, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out.buffer;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type DocxRun = { readonly text: string; readonly rtl?: boolean; readonly softHyphenAfter?: boolean };
export type DocxBlock =
  | { readonly kind: "p"; readonly runs: readonly DocxRun[]; readonly bidi?: boolean }
  | { readonly kind: "table"; readonly rows: readonly (readonly string[])[] }
  | { readonly kind: "empty" };

function renderRun(run: DocxRun): string {
  const rPr = run.rtl ? "<w:rPr><w:rtl/></w:rPr>" : "";
  const hyphen = run.softHyphenAfter ? "<w:softHyphen/>" : "";
  return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(run.text)}</w:t>${hyphen}</w:r>`;
}

function renderBlock(block: DocxBlock): string {
  if (block.kind === "empty") return "<w:p/>";
  if (block.kind === "p") {
    const pPr = block.bidi ? "<w:pPr><w:bidi/></w:pPr>" : "";
    return `<w:p>${pPr}${block.runs.map(renderRun).join("")}</w:p>`;
  }
  const rows = block.rows
    .map(
      (row) =>
        "<w:tr>" +
        row
          .map(
            (cell) =>
              `<w:tc><w:p><w:r><w:t xml:space="preserve">${escapeXml(cell)}</w:t></w:r></w:p></w:tc>`,
          )
          .join("") +
        "</w:tr>",
    )
    .join("");
  return `<w:tbl>${rows}</w:tbl>`;
}

/** Builds a valid minimal `.docx` archive with pages separated by explicit page breaks. */
export function makeDocx(pages: readonly (readonly DocxBlock[])[]): ArrayBuffer {
  const body = pages
    .map((blocks, i) => {
      const content = blocks.map(renderBlock).join("");
      const br = i < pages.length - 1 ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : "";
      return content + br;
    })
    .join("");
  return writeZip([
    [
      "[Content_Types].xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        "</Types>",
    ],
    [
      "_rels/.rels",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        "</Relationships>",
    ],
    [
      "word/_rels/document.xml.rels",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        "</Relationships>",
    ],
    [
      "word/styles.xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>',
    ],
    [
      "word/document.xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        `<w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body>` +
        "</w:document>",
    ],
  ]);
}

/** Builds a Word specification page with inline soft hyphens, hard hyphen and a table. */
export function makeSpecDocx(): ArrayBuffer {
  return makeDocx([
    [
      {
        kind: "p",
        runs: [
          { text: "The maximum operating tem", softHyphenAfter: true },
          { text: "perature and pressure-relief valve rating shall govern distri", softHyphenAfter: true },
          { text: "bution across both filter beds." },
        ],
      },
      {
        kind: "table",
        rows: [
          ["Parameter", "Value"],
          ["Corrosion allowance", "1.5 mm"],
        ],
      },
    ],
  ]);
}

/** Builds a multi-page Word document with distinct markers on every page. */
export function makeMultiPageDocx(pageCount: number): ArrayBuffer {
  return makeDocx(
    Array.from({ length: pageCount }, (_, i) => [
      { kind: "p", runs: [{ text: `WPAGE-${i + 1}-START Clause ${i + 1}.1 requirement.` }] },
      { kind: "p", runs: [{ text: `Word page ${i + 1} middle specification paragraph.` }] },
      { kind: "p", runs: [{ text: `WPAGE-${i + 1}-END End of word clause ${i + 1}.` }] },
    ]),
  );
}
