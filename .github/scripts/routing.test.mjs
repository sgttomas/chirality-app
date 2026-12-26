import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";
import { route, compare } from "./classify-changes.mjs";
import { scanRepo } from "./safety-scan.mjs";
import { checkProject, checkWorkflows } from "./verify-project.mjs";

test("only known non-product documents get the short route", () => {
  assert(
    !route(["docs/PRD.md", "docs/SECURITY.md", "docs/DESIGN.md", "README.md", "execution/PKG-10/DEL-10-01/ScopeOfWork.md"]).code,
  );
  for (const name of [
    "methods/engineer-the-environment/SKILL.md",
    "methods/library.json",
    "LICENSE.md",
    "THIRD_PARTY_NOTICES.md",
    "frontend/host/navigation.patch",
    "package-lock.json",
  ]) {
    assert(route(["docs/PRD.md", name]).code, name);
  }
  for (const input of [
    [],
    [".github/workflows/checks.yml"],
    ["unknown.md"],
    ["frontend/upstream.json"],
    ["frontend/host/navigation.patch"],
    ["frontend/artwork/shell.patch"],
    ["frontend/workbook/viewer.patch"],
    ["frontend/document/document.patch"],
  ]) {
    const result = route(input);
    assert(result.code && result.full && result.review);
  }
  assert(route(["README.md"], "workflow_dispatch").full);
  assert.throws(() => compare({ GITHUB_SHA: "0".repeat(40) }), /revision/);
  assert(compare({ GITHUB_EVENT_NAME: "pull_request", GITHUB_BASE_SHA: "invalid" }).full);
});

test("renaming an executable input into documentation still counts its removed path", () => {
  const fixture = scratch();
  try {
    const { file, git } = fixture;
    file("frontend/host/navigation.patch", "input");
    git("commit", "-qm", "base");
    const base = git("rev-parse", "HEAD");
    mkdirSync(join(fixture.dir, "docs"));
    git("mv", "frontend/host/navigation.patch", "docs/example.md");
    git("commit", "-qm", "move");
    const result = compare(
      { GITHUB_EVENT_NAME: "pull_request", GITHUB_BASE_SHA: base },
      fixture.dir,
    );
    assert.equal(result.base, base);
    assert(result.code && result.changed.includes("frontend/host/navigation.patch"));
    const mg = compare(
      { GITHUB_EVENT_NAME: "merge_group", GITHUB_BASE_SHA: base },
      fixture.dir,
    );
    assert.equal(mg.base, base);
    assert(mg.code && mg.changed.includes("frontend/host/navigation.patch"));
  } finally {
    fixture.remove();
  }
});

function scratch() {
  const dir = mkdtempSync(join(tmpdir(), "routing-"));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { cwd: dir, encoding: "utf8" },
    ).trim();
  git("init", "-q");
  return {
    dir,
    git,
    file(name, value) {
      mkdirSync(join(dir, name, ".."), { recursive: true });
      writeFileSync(join(dir, name), value);
      git("add", "--force", "--", name);
    },
    remove() {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("the safety scan detects each class in a temporary tracked tree", () => {
  const fixture = scratch();
  try {
    fixture.file("README.md", "A readable document");
    assert.deepEqual(scanRepo(fixture.dir).findings, []);
    const bad = new Map([
      ["frontend/desk/catalog.json", "{}"],
      [".t3/state.sqlite", "sample"],
      [".codex/auth.json", "{}"],
      ["apps/desktop/example.md", "removed"],
      ["binary", Buffer.from([1, 0, 1])],
      ["input", "<".repeat(7) + " branch"],
      ["sample.md", "ghp_" + "x".repeat(40)],
    ]);
    for (const [path, value] of bad) fixture.file(path, value);
    const findings = scanRepo(fixture.dir).findings;
    for (const path of bad.keys())
      assert(
        findings.some((line) => line.startsWith(path + ":")),
        path,
      );
  } finally {
    fixture.remove();
  }
});

test("omitted commands, invalid warrants and ignored failures fail the project check", () => {
  const checks = readFileSync(".github/workflows/checks.yml", "utf8");
  const nightly = readFileSync(".github/workflows/nightly.yml", "utf8");
  const scopes = new Map([["DEL-11-02", "- **AC-001** — Route\n- **AC-002** — Exercise\n"]]);
  checkWorkflows(checks, nightly, scopes);
  for (const edit of [
    checks.replace("npm run direct", "true"),
    checks.replace("AC-001", "AC-999"),
    checks.replace("id: changes", "id: changes\n        continue-on-error: true"),
    checks.replace("if: steps.changes.outputs.code == 'true'", "if: false"),
  ])
    assert.throws(() => checkWorkflows(edit, nightly, scopes));
  assert.throws(() => checkWorkflows(checks, nightly.replace(" --full", ""), scopes));
  assert.throws(() =>
    checkWorkflows(checks, nightly.replace("npm run inputs", "echo inputs"), scopes),
  );
  assert.throws(() => checkWorkflows(checks.replace("# Warrant:", "# Missing:"), nightly, scopes));
});

test("short-route controls catch broken project bindings, source boundaries and missing checks", () => {
  const fixture = scratch();
  try {
    const root = process.cwd();
    const input = (path) => readFileSync(join(root, path));
    for (const name of execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
      .split("\0")
      .filter(Boolean)) {
      const target = join(fixture.dir, name);
      mkdirSync(join(target, ".."), { recursive: true });
      writeFileSync(target, input(name));
    }
    fixture.git("add", "--all");
    const check = () => checkProject(fixture.dir);
    check();
    function change(path, before, after, reason) {
      const full = join(fixture.dir, path);
      const original = readFileSync(full, "utf8");
      assert(original.includes(before), "Control fixture drift: " + path);
      try {
        writeFileSync(full, original.replaceAll(before, after));
        assert.throws(check, reason);
      } finally {
        writeFileSync(full, original);
      }
    }
    const structure = "execution/PRODUCT_STRUCTURE.md";
    const needs = "execution/PKG-09/DEL-09-03/deliverable.yaml";
    change(
      "execution/_Decomposition/DECOMPOSITION.md",
      "## Allocation",
      "## Work",
      /Structure differs/,
    );
    const register = "execution/_Decomposition/Deliverables.csv";
    const early = input(register)
      .toString()
      .split("\n")
      .find((line) => line.startsWith("DEL-11-03,"));
    change(register, early, early.replace(/,\d+$/, ",8"), /Late prerequisite/);
    change(needs, "::AC-003", "::AC-799", /Bad criterion/);
    change(needs, "id: DEL-09-03", "id: DEL-09-04", /DEL-09-04/);
    change(needs, "condition:", "absent:", /empty condition/);
    change(needs, "checks:\n", "checks:\n  - absent.test.mjs\n", /Unmatched input/);
    change(structure, "`frontend/host/`", "`frontend/host/`, `frontend/desk/`", /Module ownership/);
    change(structure, "MOD-09, MOD-11 |", "MOD-09, MOD-13 |", /dependency order/);
    change("frontend/desk/SkillDesk.tsx", 'from "react"', 'from "../host/SkillPage"', /depends on/);
    change(
      "tools/README.md",
      "7d83e0cad934e53da313b1e4e410695d9706669d",
      "omitted",
      /Undocumented source pin/,
    );
    change(
      "package.json",
      '"test:browser": "node tests/offline.mjs"',
      '"test:browser": "true"',
      /true/,
    );
    change("package.json", "node --test tests/*.test.mjs", "echo skipped", /skipped/);
    change(".github/workflows/nightly.yml", "report-failure:", "report-missing:", /nightly/);
    fixture.file("unassigned.ts", "export const sample = 1;");
    assert.throws(check, /No declared scope/);
  } finally {
    fixture.remove();
  }
});

test("the view checks require the early tools, never the final package they supply", () => {
  const inputs = (id) =>
    parse(
      readFileSync("execution/PKG-" + id.slice(0, 2) + "/DEL-" + id + "/deliverable.yaml", "utf8"),
    )
      .needs.filter((ref) => ref.gating !== false)
      .map((ref) => ref.from);
  for (const id of ["09-02", "09-03", "10-01", "10-02"]) {
    assert(inputs(id).includes("DEL-11-03"), id);
    assert(!inputs(id).includes("DEL-11-01"), id);
    assert(inputs("11-01").includes("DEL-" + id), id);
  }
  assert(inputs("11-01").includes("DEL-11-03"));
});
