// Compare all desktop entries and emitted chunks at the actual Vite configuration.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { build } from "vite";

const root = process.cwd();
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const manifest = read("package.json");
const native = read("src-tauri/tauri.conf.json");
const release = read("src-tauri/tauri.release.conf.json");
assert.equal(manifest.scripts.build, "vite build");
assert.equal(manifest.scripts["build:study"], "vite build --mode study");
assert.equal(manifest.scripts["dev:study"], "vite --mode study --host 127.0.0.1");
for (const config of [native.build, { ...native.build, ...release.build }]) {
  assert.equal(resolve("src-tauri", config.frontendDist), resolve("dist"));
  assert.equal(config.beforeBuildCommand, "npm run library && npm run codex && npm run build");
}

function files(dir) {
  return readdirSync(dir, { recursive: true }).sort().filter(path => statSync(join(dir, path)).isFile());
}

function hashes(dir) {
  return Object.fromEntries(files(dir).map(file =>
    [file, createHash("sha256").update(readFileSync(join(dir, file))).digest("hex")]));
}

async function examine(mode) {
  const study = mode === "study";
  const dir = study ? "dist-study" : "dist";
  const sources = new Set();
  const result = await build({ mode, logLevel: "error", plugins: [{
    name: "observe-build",
    configResolved(config) {
      assert.equal(resolve(config.build.outDir), resolve(dir));
      assert.equal(config.publicDir, "", "Unexpected public inputs");
    },
    generateBundle() {
      for (const id of this.getModuleIds()) sources.add(relative(root, id));
    },
  }] });
  const output = [result].flat().flatMap(r => r.output);
  const chunks = output.filter(item => item.type === "chunk");
  const modules = new Set(chunks.flatMap(chunk => Object.keys(chunk.modules).map(id => relative(root, id))));
  const own = paths => [...paths].filter(p => /^(src|work)\//.test(p)).sort();
  const entry = study ? "src/study/main.tsx" : "src/main.tsx";
  const entries = chunks.filter(chunk => chunk.isEntry);
  assert.equal(entries.length, 1);
  assert.ok(entries[0].modules[join(root, entry)], "Wrong entry chunk");
  assert.ok(chunks.some(chunk => chunk.isDynamicEntry), "Missing browser scene chunk");
  for (const paths of [sources, modules]) {
    for (const path of [entry, "src/App.tsx", "src/connect.ts", "src/agent.ts", "src/workflows.ts", "src/workflow-history.tsx"]) {
      assert.ok(paths.has(path), "Missing " + path);
    }
    if (study) {
      for (const path of ["src/study/Study.tsx", "src/study/Scratchpad.tsx", "src/study/Contribution.tsx",
        "src/study/Reply.tsx", "src/study/passages.ts", "work/src/index.ts"]) {
        assert.ok(paths.has(path), "Missing study module " + path);
      }
      assert.ok(!paths.has("src/main.tsx"), "Agent entry in study build");
    } else {
      assert.deepEqual(own(paths).filter(p => /^(src\/study|work)\//.test(p)), []);
    }
  }
  assert.equal(sources.has("src/study/scratchpad.css"), study);
  assert.deepEqual(files(dir), output.map(item => item.fileName).sort());
  const html = readFileSync(join(dir, "index.html"), "utf8");
  assert.ok(html.includes('src="/' + entries[0].fileName + '"'));
  const text = files(dir).filter(f => /\.(html|js|css)$/.test(f)).map(f => readFileSync(join(dir, f), "utf8")).join("\n");
  for (const marker of ["Alternative relationship", "Keep a copy", ".scratchpad", "Reverse order",
    "Prepare for Agent", "Withdraw permission", "I shared this copy"]) {
    assert.equal(text.includes(marker), study, "Wrong output for " + marker);
  }
  if (!study) assert.doesNotMatch(text, /(?:src\/study\/|work\/src\/|dist-study)/);
  console.log(JSON.stringify({ mode, entry, modules: own(modules), chunks: chunks.map(c => c.fileName), files: files(dir) }));
  return hashes(dir);
}

const clean = await examine("production");
const optIn = await examine("study");
assert.deepEqual(hashes("dist"), clean, "Study changed ordinary output");
const warm = await examine("production");
assert.deepEqual(warm, clean, "Warm production differs from the ordinary reference");
assert.deepEqual(hashes("dist-study"), optIn, "Production changed study output");
assert.ok(existsSync("dist/index.html") && existsSync("dist-study/index.html"));
