import { expect, it } from "vite-plus/test";
import JSZip from "jszip";
import { prepareOffice } from "~/components/files/officeArchive";
import { previousSave, savedAt } from "./versions";
import { writeBook } from "./testBooks";

const saved = "2026-12-01T10:11:12Z";
const modified = '<dcterms:modified xsi:type="dcterms:W3CDTF">';
const meta = "docProps/core.xml";

it.each([
  ["a comment", `<!--${modified}2025-01-01T00:00:00Z</dcterms:modified>-->${modified}${saved}`],
  ["CDATA", `${modified}<![CDATA[${saved}]]>`],
])("uses the actual modification date with %s in the core properties", async (_, xml) => {
  const zip = await JSZip.loadAsync(await writeBook({ S: { A1: 1 } }, { saved }));
  const rels = await zip.file("_rels/.rels")!.async("string");
  zip.file(
    "_rels/.rels",
    rels.replace(
      "</Relationships>",
      '<Relationship Id="core" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
    ),
  );
  const types = await zip.file("[Content_Types].xml")!.async("string");
  zip.file(
    "[Content_Types].xml",
    types.replace(
      "</Types>",
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
    ),
  );
  const core = await zip.file(meta)!.async("string");
  zip.file(meta, core.replace(modified + saved, xml));
  const original = await prepareOffice(await zip.generateAsync({ type: "arraybuffer" }), "xlsx");
  const current = await prepareOffice(
    await writeBook({ S: { A1: 2 } }, { saved: "2026-12-02T00:00:00Z" }),
    "xlsx",
  );
  previousSave(xml, original.bytes);
  expect({
    comparison: savedAt(original.bytes),
    previous: previousSave(xml, current.bytes)?.saved,
  }).toEqual({ comparison: Date.parse(saved), previous: Date.parse(saved) });
});
