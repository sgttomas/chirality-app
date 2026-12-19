// @vitest-environment node
// A disposable Library archive and a bundle with no supplier executable.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { featuredWorkflows } from "../src/workflows.ts";
import { stage } from "./library.mjs";
import { inventory } from "./resource-check.mjs";
import {
  checkLicences, checkMappings, comparison, desktop, development, edition, release, retiredWorkflows, verifyLibrary,
} from "./resources.mjs";

const root = mkdtempSync(join(tmpdir(), "resource test "));
const source = join(root, "desktop");
const staged = join(source, "src-tauri");
const app = join(root, "Chirality Dev.app");
const installed = join(app, "Contents/Resources");
const library = `library/${edition.tag}`;
const font = "LICENSE-IBM-Plex-OFL.txt";
const ui = "node_modules/@chirality/engine-ui";
const sha = (data) => createHash("sha256").update(data).digest("hex");

function put(path, content, mode = 0o644) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, { mode });
}

function treeDigest(tree) {
  const lines = [...inventory(tree)].map(([path, file]) => `${file.sha256}  ${file.execute & 0o100 ? "x" : "-"}  ${path}`);
  return sha(lines.sort().join("\n") + "\n");
}

function fixture(group, selection, entries) {
  const container = join(root, `${group}-source`);
  const tree = join(container, selection.archive.root ?? "");
  for (const [path, content, mode] of entries) put(join(tree, path), content, mode);
  const archive = join(root, selection.archive.name);
  execFileSync("tar", ["-czf", archive, "-C", container, "."], { env: { ...process.env, COPYFILE_DISABLE: "1" } });
  const bytes = readFileSync(archive);
  const meta = {
    ...selection, archive: { ...selection.archive, sha256: sha(bytes), size: bytes.length },
    files: entries.length, digest: treeDigest(tree),
  };
  put(join(source, `${group}.json`), JSON.stringify(meta));
  return meta;
}

const active = [
  "analysis-binding", "audit-scope-closure", "bounded-reconciliation", "compare-library-derivations",
  "construct-local-work-graph", "create-workflow", "data-app-build", "data-app-spec", "define-work",
  "dependency-extract", "domain-knowledge-intake", "prepare-sources-and-dbm", "project-decomp",
  "project-setup", "reconciliation", "reflect-on-work", "reverse-engineer-software", "scope-change",
  "scope-of-work", "software-decomp", "software-prd",
];
const retired = ["project-setup-retained", "review"];

let lib, verifyFixture;
beforeAll(() => {
  for (const path of [
    `${ui}/${font}`, `${ui}/package.json`, "src/workflows.ts", "src-tauri/icons/icon.icns",
    "src-tauri/tauri.conf.json", "src-tauri/tauri.release.conf.json",
    ...["library", "bundle-check", "resource-check", "resources"].map((script) => `scripts/${script}.mjs`),
  ]) put(join(source, path), readFileSync(join(desktop, path)));
  lib = fixture("library", edition, [
    ["LICENSE.md", "Library licence"],
    ["tools/validation/validate_enum.py", "import sys\nsys.exit(0 if sys.argv[1:] == ['BASIS_OF_ESTIMATE', 'QUOTE'] else 1)\n", 0o755],
    ...active.map((name) => [`workflows/${name}/WORKFLOW.md`, `---\nname: ${name}\n---\n# Example\n`]),
  ]);
  // Load the verifier beside the synthetic pin once for all unchanged-pin checks.
  verifyFixture = createRequire(import.meta.url)(join(source, "scripts/resources.mjs")).verifyLibrary;
  stage(join(root, lib.archive.name), join(staged, "library"), lib);
  for (const [input, output] of Object.entries(development.bundle.resources)) {
    const to = join(installed, output);
    mkdirSync(dirname(to), { recursive: true });
    cpSync(join(staged, input), to, { recursive: true });
  }
  copyFileSync(join(staged, "icons/icon.icns"), join(installed, "icon.icns"));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

function cli(script, ...args) {
  return spawnSync(process.execPath, [join(source, "scripts", script), ...args], {
    cwd: root, encoding: "utf8", env: { PATH: `${root}/bin:${process.env.PATH}`, CODEX_HOME: join(root, "home") },
  });
}

describe("resource commands", { timeout: 20_000 }, () => {
  it("checks the selected and earlier catalogues without borrowing a featured method from a preserved copy", () => {
    const base = join(root, "projection");
    const tag = "library-v4.0.0";
    const tree = join(base, tag);
    const method = (name) => `workflows/${name}/WORKFLOW.md`;
    const body = (name) => `---\nname: ${name}\n---\n# Synthetic method\n`;
    put(join(tree, "LICENSE.md"), "Example");
    put(join(tree, "tools/validation/validate_enum.py"), readFileSync(join(installed, library, "tools/validation/validate_enum.py")));
    for (const name of active) put(join(tree, method(name)), body(name));
    put(join(tree, "preserved", method("scope-of-work")), body("scope-of-work"));
    const selected = () => ({ tag, files: inventory(tree).size, digest: treeDigest(tree) });
    const expected = selected();
    expect(verifyLibrary(base, expected)).toContain("14 featured workflows");
    expect(libraryCheck(installed)).toContain("14 featured workflows");
    const legacyTag = "library-v3.8.0";
    const prior = join(root, "prior");
    const legacy = join(prior, legacyTag);
    cpSync(tree, legacy, { recursive: true });
    for (const name of retired) put(join(legacy, method(name)), body(name));
    const priorSelection = () => ({ tag: legacyTag, files: inventory(legacy).size, digest: treeDigest(legacy) });
    expect(verifyLibrary(prior, priorSelection())).toContain("16 featured workflows");
    const next = "library-v4.1.0";
    renameSync(tree, join(base, next));
    try {
      expect(() => verifyLibrary(base, { ...expected, tag: next })).toThrow(/project-setup-retained/);
      // A different tree cannot claim the comparison catalogue by copying the tag and commit.
      expect(() => verifyLibrary(base, { ...comparison, ...expected, tag: next })).toThrow(/project-setup-retained/);
      expect(() => verifyLibrary(base, comparison)).toThrow(/files, digest/);
    } finally {
      renameSync(join(base, next), tree);
    }
    for (const name of retired) {
      // Library 3.8.0 still requires the methods that 4.0.0 retired.
      replace(join(legacy, "workflows", name), absent, () => verifyLibrary(prior, priorSelection()), new RegExp(name));
      put(join(tree, method(name)), body("other"));
      expect(() => verifyLibrary(base, selected())).toThrow(/retired/i);
      rmSync(join(tree, "workflows", name), { recursive: true });
      for (const header of [
        body(`"${name}"`), body(name + "\u0085"), body(name).replace("---", "---\u0085"),
        body("analysis-binding\nname: '" + name + "'"),
      ]) {
        put(join(tree, method("analysis-binding")), header);
        expect(() => verifyLibrary(base, selected()), JSON.stringify(header)).toThrow(/retired/i);
      }
      put(join(tree, method("analysis-binding")), body("analysis-binding"));
    }
    for (const name of featuredWorkflows.filter(item => !retired.includes(item))) {
      const dir = join(tree, "workflows", name);
      rmSync(dir, { recursive: true });
      expect(() => verifyLibrary(base, selected())).toThrow(new RegExp(name));
      put(join(tree, method(name)), body(name));
    }
    put(join(tree, method("analysis-binding")), "changed");
    expect(() => verifyLibrary(base, expected)).toThrow(/files, digest/);
    put(join(tree, method("analysis-binding")), body("analysis-binding"));
    replace(join(tree, "tools/validation/validate_enum.py"), path => put(path, "import sys\nsys.exit(0)\n"),
      () => verifyLibrary(base, selected()), /Library enum check failed for GUESS/);
    expect(verifyLibrary(base, expected)).toContain("14 featured workflows");
  });

  it("rejects a different effective featured name even if the first name matches", () => {
    const dir = join(installed, library);
    const chosen = join(dir, "workflows/software-prd/WORKFLOW.md");
    const verify = () => checkRepinnedCatalogue(installed);
    for (const text of ["---\nname: software-prd\nname: another\n---", "---\nname: another\n---\nname: software-prd",
      "# No front matter\nname: software-prd"]) {
      replace(chosen, path => put(path, text), verify, /wrong featured workflow/);
    }
  });

  it("exercises the Library stager against an independent extraction, including rejected replacements", () => {
    const run = cli("resource-check.mjs", "--library", join(root, lib.archive.name));
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("five rejected replacements");
  });

  it("uses the exact 4.1.0 release for staging and isolated comparisons", () => {
    expect(edition).toEqual({
      tag: "library-v4.1.0", commit: "3d7f6794cc0c180bff71706fe55ca86e71c3edaa",
      archive: {
        name: "chirality-library-4.1.0-source.tar.gz", root: "chirality-library-4.1.0", size: 2047559,
        sha256: "2493f4148882650ee0c94cb42cc281a0589707a05dcff15ed7d047561b63de1e",
      },
      files: 423, digest: "5a85d2ea21ca164a8bd9bf7d5718763c25ebac01429fe1e2d3e8b6b86f7c4830",
    });
    expect(comparison).toEqual(edition);
    expect(Object.isFrozen(comparison)).toBe(true);
    expect(Object.isFrozen(comparison.archive)).toBe(true);
    expect(retiredWorkflows(structuredClone(comparison))).toEqual(retired);
    for (const change of [
      { tag: "library-v4.0.1" }, { tag: "library-v4.1.1" }, { commit: "0".repeat(40) }, { digest: "0".repeat(64) },
      { archive: { ...comparison.archive, sha256: "0".repeat(64) } },
    ]) {
      expect(retiredWorkflows({ ...comparison, ...change })).toEqual([]);
    }
  });

  it("compares the pinned archive in isolation and refuses substitutes on both routes", () => {
    const selected = join(root, lib.archive.name);
    const result = cli("resource-check.mjs", "--compare-library", selected);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("14 featured workflows");
    expect(result.stdout).toContain("Compatibility check only. The App selects library-v4.1.0.");
    const other = join(root, "chirality-library-4.0.1-source.tar.gz");
    const changed = readFileSync(selected);
    changed[0] ^= 1;
    for (const mode of ["--library", "--compare-library"]) {
      put(other, "wrong size");
      const wrongSize = cli("resource-check.mjs", mode, other);
      expect(wrongSize.status).toBe(1);
      expect(wrongSize.stderr).toContain(`Wrong size for ${lib.archive.name}`);
      put(other, changed);
      const mismatch = cli("resource-check.mjs", mode, other);
      expect(mismatch.status).toBe(1);
      expect(mismatch.stderr).toContain(`Wrong SHA-256 for ${lib.archive.name}`);
    }
    expect(cli("resource-check.mjs", "--compare-library").status).toBe(1);
    expect(cli("resource-check.mjs", "--compare-library", selected, staged).status).toBe(1);
    expect(cli("resource-check.mjs", "--staged", staged).status).toBe(0);
    expect(cli("bundle-check.mjs", app).status).toBe(0);
  });

  it("checks staged and assembled trees and returns nonzero for a wrong archive or incomplete command", () => {
    for (const run of [cli("resource-check.mjs", "--staged", staged), cli("bundle-check.mjs", app)]) {
      expect(run.status, run.stderr).toBe(0);
      expect(run.stdout).toContain("development and release mappings");
    }
    const wrong = cli("resource-check.mjs", "--library", join(source, "library.json"));
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain(lib.archive.name);
    expect(cli("resource-check.mjs", "--library").status).toBe(1);
  });

  it.each([library])("fails the staged command on the native build's empty %s placeholder", (path) => {
    const current = join(staged, path);
    const saved = join(root, "saved");
    renameSync(current, saved);
    try {
      mkdirSync(current);
      const result = cli("resource-check.mjs", "--staged", staged);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("empty folder");
    } finally {
      rmSync(current, { recursive: true, force: true });
      renameSync(saved, current);
    }
    expect(cli("resource-check.mjs", "--staged", staged).status).toBe(0);
  });

  it("reads the release override even when the development resources match", () => {
    const config = join(staged, "tauri.release.conf.json");
    const original = readFileSync(config);
    try {
      const bundle = { resources: { [`${library}/`]: "wrong" } };
      put(config, JSON.stringify({ ...release, bundle }));
      const result = cli("bundle-check.mjs", app);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Chirality resource mappings differ");
    } finally {
      writeFileSync(config, original);
    }
    expect(cli("bundle-check.mjs", app).status).toBe(0);
  });

  it.each(["codex", "claude-code", "antigravity"])("refuses a harness staged beside the Library (%s)", (name) => {
    const extra = join(staged, name);
    mkdirSync(extra);
    try {
      const result = cli("resource-check.mjs", "--staged", staged);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Unexpected bundled harness");
    } finally {
      rmSync(extra, { recursive: true });
    }
  });

  it.each(["study.js", "codex", "claude-code", "antigravity"])("rejects an unexpected %s resource", (name) => {
    const extra = join(installed, name);
    put(extra, "unrelated");
    const run = cli("bundle-check.mjs", app);
    rmSync(extra);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Unexpected resource roots");
    expect(cli("bundle-check.mjs", app).status).toBe(0);
  });
});

describe("effective identity mappings", () => {
  it("checks the current identities and inherited resources under a partial release overlay", () => {
    checkMappings();
    checkMappings(development, { ...release, bundle: { resources: { [`${library}/`]: `${library}/` } } });
    expect(() => checkMappings(development, { ...release, identifier: development.identifier })).toThrow();
  });

  it.each(["development", "release"])("rejects each changed input or destination in %s", (identity) => {
    const mutate = (patch) => {
      const base = structuredClone(development);
      const overlay = structuredClone(release);
      if (identity === "development") Object.assign(base.bundle.resources, patch);
      else overlay.bundle = { resources: patch };
      expect(() => checkMappings(base, overlay)).toThrow(/resource mappings differ/);
      checkMappings();
    };
    for (const input of Object.keys(development.bundle.resources)) {
      mutate({ [input]: "redirected" });
      mutate({ [input]: null });
    }
    mutate({ "library/library-v9/": "library/library-v9/" });
    mutate({ "../study.js": "study.js" });
  });
});

// Isolate each failure and recheck the restored tree before the next change.
function replace(path, mutate, check, reason) {
  const original = join(root, "saved");
  renameSync(path, original);
  try {
    mutate(path, original);
    expect(check).toThrow(reason);
  } finally {
    rmSync(path, { recursive: true, force: true });
    renameSync(original, path);
  }
  check();
}

const absent = () => {};
const alter = (path) => put(path, "changed");
const linked = (path, saved) => symlinkSync(saved, path);
const licences = () => checkLicences(installed, source);
const libraryCheck = dir => verifyFixture(join(dir, "library"));

// Give the CLI a fresh pin to test a bad method name independently of the changed tree digest.
function checkRepinnedCatalogue(dir) {
  const pin = join(source, "library.json");
  const original = readFileSync(pin);
  try {
    put(pin, JSON.stringify({ ...lib, digest: treeDigest(join(dir, library)) }));
    const result = cli("resource-check.mjs", "--staged", dir);
    if (result.status !== 0) throw new Error(result.stderr);
  } finally {
    writeFileSync(pin, original);
  }
}

describe("complete resources", () => {
  it.each([`licenses/${font}`])("checks missing and altered %s on each side", (output) => {
    const input = output.endsWith(font) ? `${ui}/${font}` : output;
    for (const path of [join(source, input), join(installed, output)]) {
      replace(path, absent, licences, /missing|empty folder|Incomplete|resolve|find module/);
      replace(path, alter, licences, /Changed/);
      replace(path, linked, licences, /not a file|is a link/);
    }
  });

  it.each([`${library}/LICENSE.md`, `${library}/workflows/software-prd/WORKFLOW.md`])(
    "rejects missing or changed package content at %s", (path) => {
      const check = () => libraryCheck(installed);
      replace(join(installed, path), absent, check, /files, digest|empty folder/);
      replace(join(installed, path), alter, check, /files, digest/);
    },
  );

  it.each([library])("rejects placeholders, empty parents and another edition for %s", (path) => {
    for (const dir of [staged, installed]) {
      const check = () => libraryCheck(dir);
      const group = join(dir, dirname(path));
      replace(group, (p) => mkdirSync(p), check, /missing/);
      replace(join(dir, path), (p) => mkdirSync(p), check, /empty folder/);
      const stale = join(group, "library-v4.0.1");
      mkdirSync(stale);
      expect(check).toThrow(/holds more than/);
      rmSync(stale, { recursive: true });
      check();
    }
  });

  it("requires the selected icon alongside the assembled resources", () => {
    const icon = join(installed, "icon.icns");
    replace(icon, absent, licences, /icon\.icns is missing/);
    replace(icon, alter, licences, /Unexpected Mac icon/);
    replace(icon, linked, licences, /not a file/);
  });

  it("rejects added licences, linked licence directories and unselected icons", () => {
    replace(join(installed, "licenses"), linked, licences, /not a directory/);
    for (const path of ["licenses/copied.txt", "other.icns"]) {
      put(join(installed, path), "extra");
      expect(licences).toThrow(/extra licences|Unexpected resource roots/);
      rmSync(join(installed, path));
      licences();
    }
  });

  it("checks file counts, entry mode and each featured name", () => {
    expect(() => verifyLibrary(join(installed, "library"), { ...lib, files: 1 })).toThrow(/files, digest/);
    replace(join(installed, library, "tools/validation/validate_enum.py"), (path, saved) => {
      copyFileSync(saved, path);
      chmodSync(path, 0o644);
    }, () => libraryCheck(installed), /files, digest/);
    const workflow = join(installed, library, "workflows", featuredWorkflows.at(-1), "WORKFLOW.md");
    replace(workflow, absent, () => libraryCheck(installed), /empty folder/);
    replace(workflow, alter, () => checkRepinnedCatalogue(installed), /wrong featured workflow/);
  });
});
