// Explicit source acquisition for a fresh build. Never consult user projects,
// move an existing checkout, install a provider or run a fetched installer.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import upstream from "../frontend/upstream.json" with { type: "json" };
import library from "../methods/library.json" with { type: "json" };
import { inventory } from "../methods/catalog.mjs";

const [destination, mode] = process.argv.slice(2);
assert(
  destination && (mode === undefined || mode === "--library-only"),
  "Specify a fresh input folder",
);
const folder = resolve(destination);
mkdirSync(folder);
const run = (tool, ...args) =>
  execFileSync(tool, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });

function fetchSource(repository, path, tag, commit) {
  assert.match(tag, /^(?:library-)?v\d+\.\d+\.\d+$/);
  assert.match(commit, /^[a-f0-9]{40}$/);
  const ref = "refs/tags/" + tag;
  run("git", "init", "-q", "--bare", path);
  const git = (...args) =>
    run("git", "--no-replace-objects", "-c", "credential.helper=", "-C", path, ...args);
  git(
    "fetch",
    "--depth=1",
    "--no-tags",
    "https://github.com/" + repository + ".git",
    ref + ":" + ref,
  );
  assert.equal(git("rev-parse", ref + "^{commit}").trim(), commit, "Unexpected tag: " + ref);
  console.log(repository, tag, commit);
  return git;
}

const git = fetchSource(
  "sgttomas/chirality-library",
  join(folder, "library.git"),
  library.tag,
  library.commit,
);
const tree = join(folder, "library");
const temporary = join(folder, "source.tar");
mkdirSync(tree);
git("archive", "--output=" + temporary, library.commit);
run("tar", "-xf", temporary, "-C", tree);
rmSync(temporary);
inventory(tree);
if (mode !== "--library-only") {
  fetchSource("pingdotgg/t3code", join(folder, "t3.git"), "v" + upstream.version, upstream.commit);
}
