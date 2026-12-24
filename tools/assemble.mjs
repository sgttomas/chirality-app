import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import upstream from "../frontend/upstream.json" with { type: "json" };
import { catalogue } from "../methods/catalog.mjs";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const sha = (data) => createHash("sha256").update(data).digest("hex");

// The complete T3 project exceeds the macOS runner's default 2 GiB V8 heap.
// Set a ceiling only for this compiler. The other build tools keep their defaults.
export function checkWebTypes(web, env, stdio = "inherit") {
  return execFileSync(
    process.execPath,
    [
      "--max-old-space-size=4608",
      join(root, "node_modules/typescript/bin/tsc"),
      "--noEmit",
      "-p",
      "tsconfig.json",
      "--extendedDiagnostics",
    ],
    { cwd: web, env, stdio },
  );
}

export async function exportHost(source, destination) {
  assert(source, "Set T3_SOURCE to a local T3 Code Git repository");
  assert.match(upstream.commit, /^[a-f0-9]{40}$/);
  const git = ["--no-replace-objects", "-C", source];
  const tag = execFileSync(
    "git",
    [...git, "rev-parse", `refs/tags/v${upstream.version}^{commit}`],
    { encoding: "utf8" },
  ).trim();
  assert.equal(tag, upstream.commit, "T3 Code tag changed");
  // Neither dirty upstream sources nor untracked configuration enter the build.
  mkdirSync(destination);
  const archive = spawn("git", [...git, "archive", "--format=tar", upstream.commit], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const extract = spawn("tar", ["-xf", "-", "-C", destination], {
    stdio: ["pipe", "inherit", "inherit"],
  });
  const [a, b] = await Promise.all([
    once(archive, "close"),
    once(extract, "close"),
    pipeline(archive.stdout, extract.stdin),
  ]);
  assert.deepEqual([a[0], b[0]], [0, 0], "Unable to export the pinned web client");
}

export function patchHost(destination, library) {
  const web = join(destination, "apps/web");
  const files = join(web, "src/chirality");
  const lock = readFileSync(join(destination, "pnpm-lock.yaml"));
  assert.equal(sha(lock), upstream.pnpmLock, "Upstream dependency lock changed");
  assert(!existsSync(files), "Use a fresh export");
  const catalog = catalogue(library);
  const edits = [
    "artwork/shell.patch",
    "look/look.patch",
    "host/navigation.patch",
    "workbook/viewer.patch",
    "document/document.patch",
  ].map((p) => join(root, "frontend", p));
  const apply = (...args) =>
    execFileSync("git", ["apply", "--no-index", ...args, ...edits], {
      cwd: destination,
      encoding: "utf8",
    });
  for (const entry of apply("--numstat", "-z").split("\0").filter(Boolean)) {
    assert.match(entry.split("\t")[2], /^apps\/web\//, "Changes outside the web client");
  }
  apply("--check");
  apply();
  mkdirSync(files);
  for (const area of ["desk", "look", "host", "workbook", "document"]) {
    const folder = join(root, "frontend", area);
    for (const file of readdirSync(folder, { withFileTypes: true })) {
      if (file.name === "catalog.json" || file.name.endsWith(".patch")) continue;
      assert(
        file.isFile() && /\.(?:tsx?|css)$/.test(file.name),
        `Unexpected frontend source: ${file.name}`,
      );
      const target = join(files, file.name);
      assert(!existsSync(target), `Overlapping frontend files: ${file.name}`);
      copyFileSync(join(folder, file.name), target);
    }
  }
  writeFileSync(join(files, "catalog.json"), JSON.stringify(catalog) + "\n");
  // The custom frontend is loaded by the installed desktop. It has no PWA
  // manifest, phone association, upstream icon or external hosting identity.
  const assets = join(web, "public");
  rmSync(assets, { recursive: true });
  mkdirSync(assets);
  copyFileSync(join(root, "frontend/artwork/chirality.svg"), join(assets, "chirality.svg"));
  assert.equal(sha(readFileSync(join(destination, "pnpm-lock.yaml"))), upstream.pnpmLock);
  return web;
}
