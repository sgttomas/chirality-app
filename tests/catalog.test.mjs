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

const source = process.env.LIBRARY_SOURCE;
const read = (p) => readFileSync(join(source, p), "utf8");
const commit = "3d7f6794cc0c180bff71706fe55ca86e71c3edaa";
const original = `https://github.com/sgttomas/chirality-library/blob/${commit}/`;

test("one Skill per active 4.1.0 workflow preserves its source, text and companions", () => {
  const { methods, notice, draft } = catalogue(source);
  const release = JSON.parse(read("workflows/index.json")).methods;
  assert.equal(notice, read("LICENSE.md"));
  assert.equal(methods.length, 21);
  assert.equal(draft.name, "engineer-the-environment");
  assert(!methods.some((m) => m.name === draft.name));
  let resources = 0;
  for (const row of release) {
    const pkg = methods.find((m) => m.name === row.name);
    assert(pkg);
    assert.deepEqual(
      Object.keys(pkg.files).sort(),
      ["LICENSE.md", ...row.resources.map((p) => (p === "WORKFLOW.md" ? "SKILL.md" : p))].sort(),
    );
    const folder = "workflows/" + row.name + "/";
    const entry = pkg.files["SKILL.md"];
    const data = parse(entry.split("---\n")[1]);
    assert.equal(data.name, row.name);
    assert.equal(data.description, row.description);
    assert.equal(data.metadata.surface, "skill");
    assert.equal(data.metadata["chirality-release"], "library-v4.1.0");
    assert.equal(data.metadata["chirality-commit"], commit);
    assert.equal(
      data.metadata["chirality-origin"],
      [row.sourceRootId, row.source, row.kind, row.name].join(":"),
    );
    assert.equal(data.metadata["chirality-path"], folder + "WORKFLOW.md");
    assert(!("allowed-tools" in data));
    assert(entry.includes(original + folder + "WORKFLOW.md"));
    assert(
      entry.includes("Compatible Chirality roles are " + row.executionRoleIds.join(", ") + "."),
    );
    assert.equal(pkg.files["LICENSE.md"], notice);
    for (const path of row.resources) {
      const input = read(folder + path);
      const out = pkg.files[path === "WORKFLOW.md" ? "SKILL.md" : path];
      if (path !== "WORKFLOW.md") resources++;
      if (path.endsWith(".md")) {
        const body =
          path === "WORKFLOW.md" ? input.slice(input.indexOf("\n---\n") + 5).trimStart() : input;
        // Only links to material outside the package are rewritten.
        const expected = body.replace(/\]\(([^\s)]+)\)/g, (raw, link) => {
          if (!link.startsWith("../")) return raw;
          const url = new URL(link, original + folder + path);
          if (url.href.startsWith(original + folder)) return raw;
          assert(url.href.startsWith(original));
          return "](" + url.href + ")";
        });
        assert(out.endsWith(expected), folder + path);
      } else {
        assert.equal(out, input, folder + path);
      }
      assert.equal(
        pkg.executable.includes(path),
        !!(lstatSync(join(source, folder + path)).mode & 0o100),
      );
    }
  }
  assert.equal(resources, 81);
  assert.equal(
    JSON.parse(
      methods.find((m) => m.name === "project-setup").files["execution.json"],
    ).compatible_roles.join(","),
    "WORKING_ITEMS",
  );
});

test("a missing condition, extra entry, changed bytes, symlink or changed executable bit invalidates the input", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "library-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(source, folder, { recursive: true });
  const condition = join(folder, "workflows/project-setup/execution.json");
  const bytes = readFileSync(condition);
  rmSync(condition);
  assert.throws(() => catalogue(folder), /Incomplete/);
  symlinkSync(join(source, "workflows/project-setup/execution.json"), condition);
  assert.throws(() => catalogue(folder), /Unexpected link/);
  rmSync(condition);
  writeFileSync(condition, "{}");
  assert.throws(() => catalogue(folder), /content, paths or modes/);
  writeFileSync(condition, bytes);
  chmodSync(condition, 0o755);
  assert.throws(() => catalogue(folder), /content, paths or modes/);
  chmodSync(condition, 0o644);
  const extra = join(folder, "workflows/project-setup/SKILL.md");
  writeFileSync(extra, "different method");
  assert.throws(() => catalogue(folder), /extra/);
  rmSync(extra);
  assert.equal(inventory(folder).size, 423);
});
