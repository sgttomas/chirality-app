// Check authorized local archives in disposable roots, or recheck existing
// src-tauri inputs without writing them. No downloads or live sessions.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync,
  renameSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { stageCodex } from "./codex.mjs";
import { recover, stage } from "./library.mjs";
import { checkLicences, checkMappings, edition, pin, verifyCodex, verifyLibrary, verifyResources } from "./resources.mjs";

const usage = `Usage from apps/desktop:
  node scripts/resource-check.mjs --library <Library.tar.gz>
  node scripts/resource-check.mjs --archives <Library.tar.gz> <Codex.tar.gz>
  node scripts/resource-check.mjs --staged <src-tauri directory>
  npm run check-bundle -- <assembled.app>`;

// Independent of the stager's walk and aggregate digest. Compare relative
// paths, bytes and execute bits against a separate extraction of the archive.
export function inventory(root) {
  const entries = new Map();
  for (const path of readdirSync(root, { recursive: true })) {
    const full = join(root, path);
    const stat = lstatSync(full);
    if (stat.isDirectory()) continue;
    assert.ok(stat.isFile(), `Unexpected link or special file at ${path}`);
    const sha256 = createHash("sha256").update(readFileSync(full)).digest("hex");
    entries.set(path, { sha256, execute: stat.mode & 0o111 });
  }
  return entries;
}

function compare(root, reference) {
  const installed = inventory(root);
  assert.equal(installed.size, reference.size, "Installed file count differs from archive");
  for (const [path, expected] of reference) assert.deepEqual(installed.get(path), expected, `Changed or missing ${path}`);
}

// Move a single original outside the source tree, then restore it even if
// the check failed. Keep the candidate separate from the good installation.
function change(source, relative, replace, trial) {
  const original = join(source, relative);
  const saved = join(source, "..", "saved");
  renameSync(original, saved);
  try {
    replace(original, saved);
    trial();
  } finally {
    rmSync(original, { force: true });
    renameSync(saved, original);
  }
}

function exerciseLibrary(source, library, selection, reference) {
  const root = join(library, selection.tag);
  const tool = [...reference].find(([, info]) => info.execute & 0o100)?.[0];
  assert.ok(tool, "Expected an executable in the Library");
  const reopen = () => {
    compare(root, reference);
    return verifyLibrary(library, selection);
  };
  const reject = (pattern) => {
    assert.throws(() => stage(source, library, selection), pattern);
    reopen();
  };
  const result = reopen();
  change(source, "LICENSE.md", () => {}, () => reject(/files, digest/));
  const extra = join(source, "study.js");
  writeFileSync(extra, "extra", { flag: "wx" });
  reject(/files, digest/);
  rmSync(extra);
  change(source, "LICENSE.md", (path) => writeFileSync(path, "changed"), () => reject(/files, digest/));
  change(source, "LICENSE.md", (path, saved) => symlinkSync(saved, path), () => reject(/is a link/));
  change(source, tool, (path, saved) => {
    copyFileSync(saved, path);
    chmodSync(path, lstatSync(saved).mode & 0o677);
  }, () => reject(/files, digest/));
  compare(source, reference);

  const work = mkdtempSync(join(library, "..", ".library-staging-"));
  renameSync(library, join(work, "previous"));
  mkdirSync(root, { recursive: true });
  recover(library, source, selection);
  reopen();
  return `${result}, five rejected replacements with original reopened, interrupted swap recovered`;
}

function exerciseSupplier(source, codex, selection, reference) {
  const root = join(codex, selection.tag);
  const reopen = () => {
    compare(root, reference);
    return verifyCodex(codex, selection);
  };
  const reject = (pattern) => {
    assert.throws(() => stageCodex(source, codex, selection), pattern);
    reopen();
  };
  const result = reopen();
  change(source, "codex-package.json", (path, saved) => {
    const meta = JSON.parse(readFileSync(saved, "utf8"));
    writeFileSync(path, JSON.stringify({ ...meta, target: "x86_64-apple-darwin" }));
  }, () => reject(/for x86_64-apple-darwin/));
  change(source, selection.entrypoint, (path) => writeFileSync(path, "changed", { mode: 0o755 }), () => reject(/is not signed by/));
  const notice = [...reference.keys()].find((path) => /(?:^|[\/_-])NOTICES?\b/i.test(path));
  assert.ok(notice, "Missing Codex package notice");
  change(source, notice, () => {}, () => reject(/files, digest|empty folder/));
  compare(source, reference);
  return `${result}, wrong target, altered entry and incomplete package rejected`;
}

function trial(input, group, selection, stager, exercise) {
  const work = mkdtempSync(join(tmpdir(), "chirality-resources-"));
  try {
    const archive = join(work, "input");
    const extracted = join(work, "extracted");
    const staged = join(work, group);
    assert.ok(lstatSync(input).isFile(), `Expected a regular archive for ${selection.tag}`);
    copyFileSync(input, archive);
    // The private copy is also the independent extraction's source.
    const size = lstatSync(archive).size;
    const sha256 = createHash("sha256").update(readFileSync(archive)).digest("hex");
    assert.equal(size, selection.archive.size, `Wrong size for ${selection.archive.name}`);
    assert.equal(sha256, selection.archive.sha256, `Wrong SHA-256 for ${selection.archive.name}`);
    stager(archive, staged, selection);
    mkdirSync(extracted);
    execFileSync("tar", ["-xf", archive, "-C", extracted]);
    let source = extracted;
    if (group === "library") {
      const wrapper = selection.archive.root;
      assert.deepEqual(readdirSync(extracted), [wrapper], "Unexpected Library archive layout");
      source = join(extracted, wrapper);
      assert.ok(lstatSync(source).isDirectory(), "Expected a Library directory");
    }
    const reference = inventory(source);
    assert.equal(reference.size, selection.files);
    console.log(`${selection.archive.name} (${size} bytes, SHA-256 ${sha256})`);
    console.log(exercise(source, staged, selection, reference));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function main(args) {
  const [mode, first, second] = args;
  if (mode === "--help" && args.length === 1) return console.log(usage);
  if (mode === "--staged" && args.length === 2) return console.log(verifyResources(resolve(first)));
  if (!(mode === "--archives" && args.length === 3 || mode === "--library" && args.length === 2)) throw new Error(usage);
  checkMappings();
  checkLicences();
  console.log("Development and release mappings, Codex source licence and notice, Engine UI font licence verified");
  trial(first, "library", edition, stage, exerciseLibrary);
  if (mode === "--archives") trial(second, "codex", pin, stageCodex, exerciseSupplier);
  else console.log("Library only. Codex package and assembled resources remain unchecked.");
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
