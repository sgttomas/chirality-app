// Common comparisons for the native inputs and the assembled Resources directory.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

import { featuredWorkflows } from "../src/workflows.ts";
import { checkCodex, checkTarget } from "./codex.mjs";
import { checkStaged, files } from "./library.mjs";

export const desktop = fileURLToPath(new URL("../", import.meta.url));
const json = (path) => JSON.parse(readFileSync(join(desktop, path), "utf8"));
export const edition = json("library.json");
export const pin = json("codex.json");
export const development = json("src-tauri/tauri.conf.json");
export const release = json("src-tauri/tauri.release.conf.json");

const font = "LICENSE-IBM-Plex-OFL.txt";
const licences = {
  "../licenses/codex/LICENSE": "licenses/codex/LICENSE",
  "../licenses/codex/NOTICE": "licenses/codex/NOTICE",
  [`../node_modules/@chirality/engine-ui/${font}`]: `licenses/${font}`,
};

// Reference bytes for the two rust-v0.171.0 source notices kept in App and
// the OFL from Engine 3c044f2. Also catch changes copied into both trees.
const referenceHashes = {
  "licenses/codex/LICENSE": "d17f227e4df5da1600391338865ce0f3055211760a36688f816941d58232d8dc",
  "licenses/codex/NOTICE": "9d71575ecfd9a843fc1677b0efb08053c6ba9fd686a0de1a6f5382fd3c220915",
  [`licenses/${font}`]: "d0283623ef57e722fd0eb688a8041589670c608ab780cd3612d06ba6f153d3fd",
};

// Tauri applies the release config as JSON Merge Patch. In particular, a
// partial resources object inherits entries and a null deletes one.
function merge(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch;
  const result = new Map(Object.entries(base ?? {}));
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) result.delete(key);
    else result.set(key, merge(result.get(key), value));
  }
  return Object.fromEntries(result);
}

export function checkMappings(base = development, overlay = release) {
  const library = `library/${edition.tag}/`;
  const codex = `codex/${pin.tag}/`;
  const expected = { [library]: library, [codex]: codex, ...licences };
  const identities = [
    [base, "com.chirality.app.dev", "Chirality Dev"],
    [merge(base, overlay), "com.chirality.app", "Chirality"],
  ];
  for (const [config, id, name] of identities) {
    assert.equal(config.identifier, id);
    assert.equal(config.productName, name);
    assert.equal(config.bundle.active, true, `${name} bundling disabled`);
    assert.deepEqual(config.bundle.resources, expected, `${name} resource mappings differ`);
    assert.deepEqual(config.bundle.icon.filter((path) => path.endsWith(".icns")), ["icons/icon.icns"]);
  }
}

const stat = (path) => lstatSync(path, { throwIfNoEntry: false });
const directory = (path) => assert.ok(stat(path)?.isDirectory(), `${path} is missing or not a directory`);
function bytes(path) {
  assert.ok(stat(path)?.isFile(), `${path} is missing or not a file`);
  return readFileSync(path);
}

// On the source side these three files live outside src-tauri. On the
// installed side no other file or directory may accompany the selected trees
// except the Mac icon Tauri copies separately from bundle.resources.
export function checkLicences(resources, source = desktop) {
  directory(join(source, "licenses"));
  directory(join(source, "licenses/codex"));
  assert.deepEqual(files(join(source, "licenses/codex")).sort(), ["LICENSE", "NOTICE"], "Incomplete or extra Codex source notices");
  const ui = createRequire(join(source, "package.json")).resolve(`@chirality/engine-ui/${font}`);
  if (resources) {
    directory(resources);
    const names = readdirSync(resources);
    const icon = "icon.icns";
    assert.ok(bytes(join(resources, icon)).equals(bytes(join(source, "src-tauri/icons", icon))), "Unexpected Mac icon");
    assert.deepEqual(names.filter((n) => n !== icon).sort(), ["codex", "library", "licenses"], "Unexpected resource roots");
    directory(join(resources, "licenses"));
    const expected = Object.values(licences).map((path) => path.slice("licenses/".length));
    assert.deepEqual(files(join(resources, "licenses")).sort(), expected.sort(), "Incomplete or extra licences");
  }
  for (const [input, output] of Object.entries(licences)) {
    const original = bytes(join(source, "src-tauri", input));
    assert.equal(createHash("sha256").update(original).digest("hex"), referenceHashes[output], `Changed source for ${output}`);
    if (basename(output) === font) assert.ok(original.equals(bytes(ui)), "The font licence differs from Engine UI");
    if (resources) assert.ok(original.equals(bytes(join(resources, output))), `Changed ${output}`);
  }
}

// Mirror the pinned Engine's single-line header names, including Rust's
// Unicode White_Space trimming. The last nonempty name is the one it lists.
function declaredNames(text) {
  const trim = value => value.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "");
  const lines = text.split(/\r?\n/);
  const names = [];
  if (trim(lines.shift()) !== "---") return names;
  for (const line of lines) {
    if (trim(line) === "---") break;
    if (!line.startsWith("name:")) continue;
    const value = trim(line.slice(5));
    const name = value.replace(/^(["'])(.*)\1$/s, "$2");
    if (name) names.push(name);
  }
  return names;
}

// Inspect immediate children of the active root. A folder can advertise a different name.
function checkRetired(workflows, retired) {
  for (const folder of readdirSync(workflows, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    assert.ok(!retired.includes(folder.name), `Unexpected retired workflow ${folder.name}`);
    const file = join(workflows, folder.name, "WORKFLOW.md");
    if (!stat(file)) continue;
    for (const name of declaredNames(bytes(file).toString("utf8"))) {
      assert.ok(!retired.includes(name), `Unexpected retired workflow ${name} in ${folder.name}`);
    }
  }
}

export function verifyLibrary(library, selection = edition) {
  const problem = checkStaged(library, selection);
  if (problem) throw new Error(problem);
  const root = join(library, selection.tag);
  assert.ok(bytes(join(root, "LICENSE.md")).length, "Empty Library licence");
  // The picker filters the supplied catalogue by name. An explicit edition
  // defines retirements. Never infer retirement from a missing file.
  const retired = selection.tag === "library-v4.0.0" ? ["project-setup-retained", "review"] : [];
  const workflows = join(root, "workflows");
  if (retired.length) checkRetired(workflows, retired);
  const featured = featuredWorkflows.filter(name => !retired.includes(name));
  assert.ok(featured.length, "No featured workflows");
  for (const name of featured) {
    assert.match(name, /^[a-z0-9-]+$/);
    const text = bytes(join(workflows, name, "WORKFLOW.md")).toString("utf8");
    assert.equal(/^name: (.+)$/m.exec(text)?.[1], name, `Missing or wrong featured workflow ${name}`);
    assert.equal(declaredNames(text).at(-1), name, `Missing or wrong featured workflow ${name}`);
  }
  for (const [value, status] of [["QUOTE", 0], ["GUESS", 1]]) {
    const result = spawnSync("python3", ["-I", "-B", "tools/validation/validate_enum.py", "BASIS_OF_ESTIMATE", value],
      { cwd: root, encoding: "utf8", timeout: 30_000 });
    assert.equal(result.status, status, `Library enum check failed for ${value}: ${result.error?.message ?? result.stderr}`);
  }
  return `${selection.tag} (${selection.files} files), enum check and ${featured.length} featured workflows`;
}

const architecture = (entry) => execFileSync("lipo", ["-archs", entry], { encoding: "utf8" }).trim();

export function verifyCodex(codex, selection = pin, signer, archs = architecture) {
  const problem = checkTarget("aarch64-apple-darwin", selection)
    ?? checkTarget(process.env.TAURI_ENV_TARGET_TRIPLE, selection)
    ?? checkCodex(codex, selection, signer);
  if (problem) throw new Error(problem);
  const entry = join(codex, selection.tag, selection.entrypoint);
  assert.equal(archs(entry), "arm64", "Expected an Apple silicon Codex executable");
  const home = mkdtempSync(join(tmpdir(), "chirality-bundle-check-codex-home-"));
  try {
    const run = spawnSync(entry, ["--version"], {
      cwd: home, env: { PATH: process.env.PATH, HOME: home, CODEX_HOME: home }, encoding: "utf8", timeout: 60_000,
    });
    const said = (run.stdout ?? "").trim();
    if (run.status !== 0 || said !== `codex-cli ${selection.version}`)
      throw new Error(`codex --version said ${JSON.stringify(said || run.error?.message || run.stderr)}, expected codex-cli ${selection.version}`);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
  return `${selection.tag} (${selection.files} files including notices), arm64, team ${selection.team}, version ${selection.version}`;
}

export function verifyResources(root, { assembled = false } = {}) {
  checkMappings();
  directory(root);
  checkLicences(assembled ? root : undefined);
  const library = verifyLibrary(join(root, "library"));
  const codex = verifyCodex(join(root, "codex"));
  return `${library}, ${codex}, Codex licence and notice, font licence, development and release mappings`;
}
