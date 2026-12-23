// The versions of a workbook this window has shown, and the one it is being compared with. A saved
// file replaces the viewer, so both have to outlive it.

export interface SeenVersion {
  readonly at: number;
  readonly bytes: ArrayBuffer;
}
export interface Baseline {
  readonly name: string;
  readonly bytes: ArrayBuffer;
  /** Whether the viewer already checked and unpacked these bytes. */
  readonly prepared: boolean;
}

const KEPT = 6;
const KEPT_BYTES = 60 * 1024 * 1024;
const seen = new Map<string, SeenVersion[]>();
const baselines = new Map<string, Baseline>();

/**
 * What a workbook holds, as its zip directory lists it: each part's name, checksum and size. T3
 * repacks a file every time it opens one, so the bytes themselves differ when nothing changed.
 */
export function fingerprint(bytes: ArrayBuffer): string {
  const view = new DataView(bytes);
  let end = bytes.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) {
    // Not a plain zip: a workbook with a password. Any change to it changes this sum.
    let sum = 0;
    for (const byte of new Uint8Array(bytes)) sum = (Math.imul(sum, 31) + byte) | 0;
    return `bytes:${bytes.byteLength}:${sum}`;
  }
  const names = new TextDecoder();
  const parts: string[] = [];
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    const [name, extra, comment] = [28, 30, 32].map((offset) => view.getUint16(at + offset, true));
    const path = names.decode(new Uint8Array(bytes, at + 46, name));
    parts.push(`${path}:${view.getUint32(at + 16, true)}:${view.getUint32(at + 24, true)}`);
    at += 46 + name! + extra! + comment!;
  }
  return parts.sort().join("\n");
}

/** Notes the version on show and returns the ones before it, newest first. */
export function rememberVersion(key: string, bytes: ArrayBuffer, now = Date.now()) {
  const list = seen.get(key) ?? [];
  const last = list.at(-1);
  if (!last || fingerprint(last.bytes) !== fingerprint(bytes)) list.push({ at: now, bytes });
  // Always keep the one before the last save. The first seen is wanted next, so drop from between.
  const total = () => list.reduce((sum, version) => sum + version.bytes.byteLength, 0);
  while (list.length > 2 && (list.length > KEPT || total() > KEPT_BYTES))
    list.splice(list.length > 3 ? 1 : 0, 1);
  seen.set(key, list);
  return list.slice(0, -1).reverse();
}

export const baselineOf = (key: string) => baselines.get(key) ?? null;
export function setBaseline(key: string, baseline: Baseline | null) {
  if (baseline) baselines.set(key, baseline);
  else baselines.delete(key);
}
