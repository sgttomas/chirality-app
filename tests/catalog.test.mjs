import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chmodSync,
  cpSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";
import { catalogue, inventory } from "../methods/catalog.mjs";
import pin from "../methods/library.json" with { type: "json" };

const source = process.env.LIBRARY_SOURCE;
const read = (p) => readFileSync(join(source, p), "utf8");
const commit = "f07ba047d05c061531b3fb4cf20a43d592a39fdc";
const original = `https://github.com/sgttomas/chirality-library/blob/${commit}/`;

test("App entry and supplied Skills use the same Library and Agent 0 can reach the Framework", () => {
  const files = inventory(source);
  const entry = readFileSync(new URL("../init-prompt.md", import.meta.url), "utf8");
  const standing = readFileSync(new URL("../AGENTS.md", import.meta.url), "utf8");
  const template = "skills/project-setup/resources/project-entry.md";
  for (const doc of [entry, standing]) {
    const { upstream } = parse(doc.split("---\n")[1]).metadata;
    assert.deepEqual(upstream, { source: template, edition: pin.tag });
  }
  assert(standing.includes(`at \`${pin.tag}\` (\`${pin.commit}\`)`));
  for (const heading of ["How agents are organised", "Before you finish"]) {
    // The template holds the passages inside a code block, so its fence ends the last one.
    const passage = (doc, end) => doc.split(`## ${heading}\n`)[1].split(end)[0].trim();
    assert.equal(passage(standing, "\n## "), passage(read(template), /\n(?:## |```)/));
  }

  const role = "agents/AGENT_HELP_HUMAN.md";
  const framework = "docs/thesis/CHIRALITY_FRAMEWORK.md";
  assert(entry.includes(`\`${role}\``));
  assert(entry.includes(`\`${framework}\``));
  assert(read(role).includes(`](../${framework})`));
  assert(files.has(framework));
});

test("Library 5.4.0's verified Skills enter the desk unchanged with explicit execution limits", () => {
  const { methods, notice } = catalogue(source);
  const release = JSON.parse(read("skills/index.json")).methods;
  const trusted = JSON.parse(read("skills/integrity.json")).packages;
  assert.equal(notice, read("LICENSE.md"));
  assert.equal(methods.length, 32);
  const names = methods.map((m) => m.name).sort();
  assert.deepEqual(names, Object.keys(trusted).sort());
  for (const required of [
    "create-skill",
    "create-workflow",
    "develop-my-thinking",
    "develop-a-method",
    "develop-an-instrument",
    "engineer-the-environment",
    "conduct-independent-review",
  ]) {
    assert(names.includes(required), "Missing skill " + required);
  }
  assert(
    methods.find((m) => m.name === "create-skill").files["resources/framework-matrix.md"],
  );
  assert(
    methods.find((m) => m.name === "engineer-the-environment").files[
      "resources/compare-conditions.md"
    ],
  );
  let resources = 0;
  for (const row of release) {
    const pkg = methods.find((m) => m.name === row.name);
    assert(pkg);
    assert.deepEqual(Object.keys(pkg.files).sort(), row.resources);
    assert.equal(pkg.origin.release, "library-v5.4.0");
    assert.equal(pkg.origin.commit, commit);
    assert.equal(pkg.origin.path, "skills/" + row.name + "/SKILL.md");
    assert.equal(pkg.origin.identity, "chirality-library:bundled:skill:" + row.name);
    assert.equal(pkg.origin.packageSha256, trusted[row.name]);
    const data = parse(pkg.files["SKILL.md"].split("---\n")[1]);
    assert.equal(data.name, row.name);
    assert.equal(data.description, row.description);
    assert.equal(data.metadata.surface, "skill");
    assert(!("allowed-tools" in data));
    const limits = JSON.parse(pkg.files["execution.json"]);
    assert.deepEqual(limits, row.execution);
    assert.deepEqual(limits.compatible_roles, row.executionRoleIds);
    const folder = "skills/" + row.name + "/";
    const links = new Set();
    for (const path of row.resources) {
      const input = readFileSync(join(source, folder, path));
      assert.deepEqual(Buffer.from(pkg.files[path]), input, row.name + "/" + path);
      if (path !== "SKILL.md") resources++;
      if (path.endsWith(".md")) {
        for (const [, ref] of pkg.files[path].matchAll(/\]\(([^\s)]+)\)/g)) {
          if (/^(?:[a-z]+:|#)/i.test(ref)) continue;
          const url = new URL(ref, original + folder + path);
          assert(url.href.startsWith(original));
          const target = decodeURIComponent(url.href.slice(original.length).split("#")[0]);
          assert(lstatSync(join(source, target)).isFile());
          if (!target.startsWith(folder)) links.add(url.href);
        }
      }
      assert.equal(
        pkg.executable.includes(path),
        !!(lstatSync(join(source, folder, path)).mode & 0o100),
      );
    }
    assert.deepEqual(pkg.origin.links, [...links].sort());
  }
  assert.equal(resources, 102);
  assert.deepEqual(
    JSON.parse(methods.find((m) => m.name === "project-setup").files["execution.json"])
      .compatible_roles,
    ["WORKING_ITEMS"],
  );
});

test("a missing condition, extra entry, changed bytes, symlink or changed executable bit invalidates the input", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "library-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(source, folder, { recursive: true });
  const condition = join(folder, "skills/project-setup/execution.json");
  const bytes = readFileSync(condition);
  rmSync(condition);
  assert.throws(() => catalogue(folder), /Incomplete/);
  symlinkSync(join(source, "skills/project-setup/execution.json"), condition);
  assert.throws(() => catalogue(folder), /Unexpected link/);
  rmSync(condition);
  writeFileSync(condition, "{}");
  assert.throws(() => catalogue(folder), /content, paths or modes/);
  writeFileSync(condition, bytes);
  chmodSync(condition, 0o755);
  assert.throws(() => catalogue(folder), /content, paths or modes/);
  chmodSync(condition, 0o644);
  const extra = join(folder, "skills/project-setup/WORKFLOW.md");
  writeFileSync(extra, "different method");
  assert.throws(() => catalogue(folder), /extra/);
  rmSync(extra);
  assert.equal(inventory(folder).size, pin.files);
});
