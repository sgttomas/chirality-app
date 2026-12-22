import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { checkWebTypes, root } from "../tools/assemble.mjs";

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "chirality-tools-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("the offline tools can exercise an early control without the application or host", (t) => {
  const dir = scratch(t);
  for (const path of ["tools/offline.mjs", "package.json", "package-lock.json", "LICENSE.md"]) {
    mkdirSync(join(dir, dirname(path)), { recursive: true });
    copyFileSync(join(root, path), join(dir, path));
  }
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
  mkdirSync(join(dir, "frontend/artwork"), { recursive: true });
  writeFileSync(join(dir, "frontend/artwork/chirality.svg"), "<svg/>");
  const desk = join(dir, "frontend/desk");
  mkdirSync(desk, { recursive: true });
  writeFileSync(join(desk, "fixture.css"), ".fixture { color: teal }");
  writeFileSync(
    join(desk, "SkillDesk.tsx"),
    'import "./fixture.css"; export const SkillDesk = () => <button className="fixture">Exercise the sample</button>;',
  );
  execFileSync(process.execPath, ["tools/offline.mjs"], { cwd: dir, stdio: "pipe" });
  const html = readFileSync(join(dir, "dist/Chirality.html"), "utf8");
  assert(html.includes("Exercise the sample") && html.includes(".fixture{"));
  assert(
    html.includes("Permission is hereby granted") &&
      html.includes("Jean-loup Gailly and Mark Adler"),
  );
  assert(!html.includes("<script src="));
});

test("the web compiler has room for T3 on a small runner and still rejects type errors", (t) => {
  const dir = scratch(t);
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ files: ["example.ts"] }));
  // Observe the heap in the actual compiler process under a restricted default.
  writeFileSync(
    join(dir, "observe.cjs"),
    'require("node:fs").writeFileSync("heap", String(require("node:v8").getHeapStatistics().heap_size_limit));',
  );
  const env = { HOME: dir, NODE_OPTIONS: "--max-old-space-size=2048 --require=./observe.cjs" };
  const input = join(dir, "example.ts");
  writeFileSync(input, "const total: number = 32;");
  checkWebTypes(dir, env, "pipe");
  assert(Number(readFileSync(join(dir, "heap"), "utf8")) >= 4096 * 1024 ** 2);
  assert(!existsSync(join(dir, "example.js")));
  writeFileSync(input, 'const total: number = "wrong";');
  assert.throws(
    () => checkWebTypes(dir, env, "pipe"),
    (error) => error.status !== 0 && error.stdout?.toString().includes("TS2322"),
  );
});
