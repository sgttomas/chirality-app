// Check a local custom frontend before offering its web/ folder to a desktop.
// Integrity relative to a known inventory is distinct from signing a release.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import upstream from "../frontend/upstream.json" with { type: "json" };
import library from "../methods/library.json" with { type: "json" };
import { root, sha } from "./assemble.mjs";

function walk(folder, readonly, each, path = "") {
  const file = join(folder, path);
  const info = lstatSync(file);
  if (readonly) assert.equal(info.mode & 0o222, 0, `Writable build input: ${file}`);
  if (info.isDirectory()) {
    const entries = readdirSync(file).sort();
    assert(entries.length, `Empty build folder: ${file}`);
    for (const entry of entries) walk(folder, readonly, each, join(path, entry));
  } else {
    assert(info.isFile() && info.nlink === 1, `Linked or non-regular build input: ${file}`);
    assert(!path.endsWith(".map"), `Source map in build: ${file}`);
  }
  each(file, path, info.isDirectory());
}

export function filesIn(folder, readonly = false) {
  const files = Object.create(null);
  walk(folder, readonly, (file, path, directory) => {
    if (!directory && path !== "inventory.json") files[path] = sha(readFileSync(file));
  });
  return files;
}

function checkWeb(output, files) {
  const content = (name) => {
    assert(Object.hasOwn(files, name), `Missing ${name}`);
    return readFileSync(join(output, name), "utf8");
  };
  for (const path of [
    "Chirality.html",
    "LICENSE.md",
    "THIRD_PARTY_NOTICES.md",
    "LIBRARY-LICENSE.md",
    "web/third-party-licenses.json",
    "web/chirality.svg",
  ])
    assert(files[path], `Missing ${path}`);
  const manifest = JSON.parse(content("web/.vite/manifest.json"));
  const main = manifest["src/main.tsx"]?.file;
  const skills = manifest["src/chirality/SkillPage.tsx"]?.file;
  assert(main && skills && main !== skills, "Expected a separate Skills page");
  const entry = manifest["index.html"];
  assert(entry?.isEntry && entry.dynamicImports?.includes("src/main.tsx"), "Missing browser entry");
  assert(
    content("web/index.html").includes('src="/' + entry.file + '"'),
    "Missing browser bootstrap",
  );
  assert(content("web/" + entry.file).includes(main.split("/").at(-1)), "Missing main import");
  assert(
    content("web/" + main).includes(
      "APP_VERSION:" + String.fromCharCode(96) + upstream.version + String.fromCharCode(96),
    ),
    "Web build for a different desktop",
  );
  assert(files["web/" + skills], "Missing compiled Skills page");
  // T3 prunes unused worker assets after creating Vite's manifest. Traverse
  // real entry points, then refuse a missing worker named by emitted code.
  const visited = new Set();
  function visit(key) {
    if (visited.has(key)) return;
    visited.add(key);
    const item = manifest[key];
    assert(item, "Missing import " + key);
    for (const path of [item.file, ...(item.css ?? []), ...(item.assets ?? [])])
      assert(files["web/" + path], "Missing asset " + path);
    for (const next of [...(item.imports ?? []), ...(item.dynamicImports ?? [])]) visit(next);
  }
  for (const [key, item] of Object.entries(manifest)) {
    if (item.isEntry || (item.isWorkerEntry && files["web/" + item.file])) visit(key);
  }
  assert(visited.has("src/chirality/SkillPage.tsx"), "Skills route is unreachable");
  const missing = Object.values(manifest)
    .filter((item) => item.isWorkerEntry && !files["web/" + item.file])
    .map((item) => item.file.split("/").at(-1));
  if (missing.length)
    for (const path of Object.keys(files)) {
      if (!/^web\/.*\.(?:m?js|html)$/.test(path)) continue;
      const data = content(path);
      for (const name of missing) assert(!data.includes(name), "Missing worker " + name);
    }
}

export function stage(output, web, app, html, notice) {
  // Only new outputs. T3 watches a previously trusted location for later edits.
  mkdirSync(output);
  const source = filesIn(web);
  cpSync(web, join(output, "web"), { recursive: true, force: false, errorOnExist: true });
  assert.deepEqual(filesIn(join(output, "web")), source, "Web assets changed while copying");
  for (const name of ["LICENSE.md", "THIRD_PARTY_NOTICES.md"]) {
    writeFileSync(join(output, name), readFileSync(join(root, name)));
  }
  writeFileSync(join(output, "LIBRARY-LICENSE.md"), notice);
  writeFileSync(join(output, "Chirality.html"), html);
  const files = filesIn(output);
  checkWeb(output, files);
  const record = { app, upstream, library, node: process.version, files };
  const bytes = Buffer.from(JSON.stringify(record, null, 2) + "\n");
  writeFileSync(join(output, "inventory.json"), bytes, { flag: "wx" });
  walk(output, false, (file, _name, dir) => chmodSync(file, dir ? 0o500 : 0o400));
  return sha(bytes);
}

export function verify(output, hostVersion, expectedDigest) {
  assert.equal(
    hostVersion,
    upstream.version,
    "Desktop changed. Restore the bundled frontend and check the new source",
  );
  const got = filesIn(output, true);
  const bytes = readFileSync(join(output, "inventory.json"));
  const digest = sha(bytes);
  assert.match(expectedDigest ?? "", /^[a-f0-9]{64}$/, "Supply the original inventory digest");
  assert.equal(digest, expectedDigest, "Inventory changed");
  const record = JSON.parse(bytes);
  assert.deepEqual(record.upstream, upstream, "Different upstream pin");
  assert.deepEqual(record.library, library, "Different Library pin");
  assert.match(record.app, /^[a-f0-9]{40}$/);
  assert.equal(sha(readFileSync(join(root, "LICENSE.md"))), got["LICENSE.md"]);
  const changed = [...new Set([...Object.keys(got), ...Object.keys(record.files)])].filter(
    (path) => record.files[path] !== got[path],
  );
  assert.equal(changed.length, 0, "Inventory mismatch: " + changed.slice(0, 4).join(", "));
  checkWeb(output, got);
  return { app: record.app, digest, files: Object.keys(got).length };
}

// A test copy was deliberately sealed just like a retained build. Only
// restore directory write bits on this run's disposable check output.
export function removeDisposable(scratch) {
  const copy = join(scratch, "check");
  if (lstatSync(copy, { throwIfNoEntry: false })?.isDirectory()) {
    walk(copy, false, (file, _name, dir) => {
      if (dir) chmodSync(file, 0o700);
    });
  }
  rmSync(scratch, { recursive: true, force: true, maxRetries: 2 });
}

export function installedVersion(app) {
  const field = (name) =>
    execFileSync(
      "/usr/libexec/PlistBuddy",
      ["-c", "Print :" + name, join(app, "Contents/Info.plist")],
      { encoding: "utf8" },
    ).trim();
  assert.equal(field("CFBundleIdentifier"), upstream.bundleId, "Different desktop application");
  return field("CFBundleShortVersionString");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [folder, digest, desktop = "/Applications/T3 Code (Beta).app"] = process.argv.slice(2);
  assert(
    folder && /^[a-f0-9]{64}$/.test(digest),
    "Supply build folder, original inventory SHA-256, and optional .app path",
  );
  const result = verify(resolve(folder), installedVersion(desktop), digest);
  console.log(
    `Matched ${result.files} files for App ${result.app} and desktop ${upstream.version}`,
  );
  console.log(join(resolve(folder), "web"));
}
