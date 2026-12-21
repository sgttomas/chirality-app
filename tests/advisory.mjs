// Map actual file:// script ranges to source without shipping source maps.
// A changed line counts when at least one of its mapped offsets executed.
import { execFileSync } from "node:child_process";
import { TraceMap, eachMapping } from "@jridgewell/trace-mapping";
import { renderOffline } from "../tools/offline.mjs";

function selections(base) {
  if (!/^[0-9a-f]{40}$/.test(base ?? "")) return null;
  const diff = execFileSync(
    "git",
    [
      "diff",
      "--no-renames",
      "--no-color",
      "-U0",
      base,
      "HEAD",
      "--",
      "frontend",
      "methods",
      "tools",
    ],
    { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  );
  const selected = new Map();
  let path;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ b/")) path = line.slice(6);
    const range = /^@@ -[\d,]+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!range || !path || !/\.(?:tsx?|mjs|patch)$/.test(path) || path.includes(".test.")) continue;
    const lines = selected.get(path) ?? new Set();
    for (let n = 0; n < Number(range[2] ?? 1); n++) lines.add(Number(range[1]) + n);
    if (lines.size) selected.set(path, lines);
  }
  return selected;
}

export function report(entries, html, base) {
  let source;
  const built = renderOffline((raw, code, map) => {
    source = { raw, code, map };
  });
  if (built !== html || source.raw !== source.code) throw Error("instrumented input differs");
  const samples = entries.filter((item) => item.source === source.code);
  if (!samples.length) throw Error("No browser coverage for this exact file");
  // V8 reports nested blocks. Traverse the mappings in generated order,
  // taking the innermost applicable block in each page load.
  const readers = samples.map(({ functions }) => {
    const ranges = functions
      .flatMap((f) => f.ranges)
      .sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
    const stack = [];
    let next = 0;
    return (offset) => {
      while (next < ranges.length && ranges[next].startOffset <= offset) {
        const range = ranges[next++];
        while (stack.length && stack.at(-1).endOffset <= range.startOffset) stack.pop();
        stack.push(range);
      }
      while (stack.length && stack.at(-1).endOffset <= offset) stack.pop();
      return stack.at(-1)?.count > 0;
    };
  });
  const offsets = [0];
  for (const line of source.code.split("\n")) offsets.push(offsets.at(-1) + line.length + 1);
  const changed = selections(base);
  const records = new Map();
  eachMapping(
    new TraceMap(source.map),
    ({ source, originalLine, generatedLine, generatedColumn }) => {
      if (!source?.startsWith("../frontend/desk/") || !/\.tsx?$/.test(source) || !originalLine)
        return;
      const path = source.slice(3);
      if (changed && !changed.get(path)?.has(originalLine)) return;
      const row = records.get(path) ?? new Map();
      const offset = offsets[generatedLine - 1] + generatedColumn;
      const hit = readers.some((read) => read(offset));
      row.set(originalLine, !!row.get(originalLine) || hit);
      records.set(path, row);
    },
  );
  console.log(
    "Advisory browser coverage for " +
      (changed ? "changed direct sources since " + base : "all direct sources (no change base)"),
  );
  for (const [name, lines] of records) {
    const missed = [...lines.keys()].filter((n) => !lines.get(n));
    console.log(
      `${name}: ${lines.size - missed.length}/${lines.size} mapped lines. Misses: ${missed.join(",") || "none"}`,
    );
  }
  if (changed) {
    const unread = [...changed.keys()].filter((k) => !records.has(k));
    console.log("Unmeasured files:", unread.join(", ") || "none");
  }
  console.log(
    "Review unmapped and removed lines, host integration and build scripts independently.",
  );
}
