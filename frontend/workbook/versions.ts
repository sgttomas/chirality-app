// The save before the one on show, and the version a workbook is being compared with. A saved file
// replaces the viewer, so both have to outlive it.

import { readXml } from "./sheetXml";

export interface PreviousSave {
  readonly bytes: ArrayBuffer;
  /** When the file says it was saved, unless the next save says the same. */
  readonly saved: number | null;
}
export interface Baseline {
  readonly name: string;
  readonly bytes: ArrayBuffer;
  /** Whether the viewer already checked and unpacked these bytes. */
  readonly prepared: boolean;
  /** When it was saved, once known. */
  readonly saved: number | null;
}

const shown = new Map<
  string,
  { readonly bytes: ArrayBuffer; readonly before: ArrayBuffer | null }
>();
const baselines = new Map<string, Baseline>();

interface Part {
  readonly path: string;
  readonly method: number;
  readonly sum: number;
  readonly packed: number;
  readonly size: number;
  readonly offset: number;
}
/** What a zip's directory lists, or null when this is no plain zip. */
function parts(bytes: ArrayBuffer): Part[] | null {
  const view = new DataView(bytes);
  let end = bytes.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) return null;
  const names = new TextDecoder();
  const list: Part[] = [];
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    const [name, extra, comment] = [28, 30, 32].map((offset) => view.getUint16(at + offset, true));
    list.push({
      path: names.decode(new Uint8Array(bytes, at + 46, name)),
      method: view.getUint16(at + 10, true),
      sum: view.getUint32(at + 16, true),
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      offset: view.getUint32(at + 42, true),
    });
    at += 46 + name! + extra! + comment!;
  }
  return list;
}

/**
 * What a workbook holds, as its zip directory lists it: each part's name, checksum and size. T3
 * repacks a file every time it opens one, so the bytes themselves differ when nothing changed.
 */
export function fingerprint(bytes: ArrayBuffer): string {
  const list = parts(bytes);
  if (list)
    return list
      .map(({ path, sum, size }) => `${path}:${sum}:${size}`)
      .sort()
      .join("\n");
  // A workbook with a password. Any change to it changes this sum.
  let sum = 0;
  for (const byte of new Uint8Array(bytes)) sum = (Math.imul(sum, 31) + byte) | 0;
  return `bytes:${bytes.byteLength}:${sum}`;
}

/** The text of a part T3 unpacked. */
function partText(bytes: ArrayBuffer, path: string): string {
  const part = parts(bytes)?.find((part) => part.path === path);
  if (!part || part.method !== 0) return "";
  const view = new DataView(bytes);
  const [name, extra] = [26, 28].map((offset) => view.getUint16(part.offset + offset, true));
  const start = part.offset + 30 + name! + extra!;
  return new TextDecoder().decode(new Uint8Array(bytes, start, part.packed));
}

/** When a workbook says it was last saved. T3 unpacks a file to show it, so this reads no other. */
export function savedAt(bytes: ArrayBuffer): number | null {
  let path = "docProps/core.xml";
  let date = "";
  let reading = false;
  try {
    // Excel keeps the date there. Programs built on .NET name the part in the file's relationships.
    readXml(partText(bytes, "_rels/.rels"), {
      open: ({ attributes }) => {
        if (attributes.Type?.value.endsWith("/metadata/core-properties"))
          path = attributes.Target?.value.replace(/^\//, "") ?? path;
      },
    });
    readXml(partText(bytes, path), {
      open: (tag) =>
        (reading = tag.local === "modified" && tag.uri === "http://purl.org/dc/terms/"),
      text: (text) => (date += reading ? text : ""),
      close: () => (reading = false),
    });
  } catch {
    return null;
  }
  const time = Date.parse(date.trim());
  return Number.isNaN(time) ? null : time;
}

/** Notes the save on show and returns the one before it, if this window showed one. */
export function previousSave(key: string, bytes: ArrayBuffer): PreviousSave | null {
  const last = shown.get(key);
  const same = last && fingerprint(last.bytes) === fingerprint(bytes);
  const before = same ? last.before : (last?.bytes ?? null);
  if (!same) shown.set(key, { bytes, before });
  if (!before) return null;
  const saved = savedAt(before);
  return { bytes: before, saved: saved === savedAt(bytes) ? null : saved };
}

export const baselineOf = (key: string) => baselines.get(key) ?? null;
export function setBaseline(key: string, baseline: Baseline | null) {
  if (baseline) baselines.set(key, baseline);
  else baselines.delete(key);
}
