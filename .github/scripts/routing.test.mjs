import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { classifyFiles, classifyFromEnv } from "./classify-changes.mjs";
import { moduleInputs, readStructure, reviewFor } from "./review-routing.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const desktop = "apps/desktop/";
const web = desktop + "src/main.tsx";
const host = desktop + "src-tauri/src/lib.rs";
const structure = "execution/PRODUCT_STRUCTURE.md";

function route(files, lines = new Map()) {
  const result = classifyFiles(files, { root, lines });
  assert.equal(result.review.required, true);
  if (result.controls || result.coverage) assert.ok(result.code, "desktop dependencies must be available");
  return result;
}

function full(actual) {
  for (const key of ["code", "controls", "coverage"]) assert.equal(actual[key], true, key);
  assert.equal(actual.review.required, true);
  assert.ok(actual.review.uncertainty.length);
}

test("all unknown paths use full checks and specify why independent review is needed", () => {
  for (const name of [desktop + "foo.toml", ".github/actions/x/action.yml", "docs/new.xyz", "unknown.md"]) {
    for (const files of [[name], ["README.md", name]]) {
      const result = route(files);
      full(result);
      assert.ok(result.review.uncertainty.some((reason) => reason.includes(name)));
    }
  }
  full(route([]));
  full(classifyFromEnv({ GITHUB_EVENT_NAME: "pull_request" }, root));
  full(classifyFromEnv({ GITHUB_EVENT_NAME: "push", GITHUB_EVENT_BEFORE: "0".repeat(40) }, root));
});

test("documentation, non-code readers and scripts select their actual routes", () => {
  for (const file of ["README.md", "docs/one/two.md", "LICENSE.md"]) {
    const result = route([file]);
    assert.deepEqual([result.code, result.controls, result.coverage], [false, false, false]);
  }
  for (const [file, readers] of [
    ["AGENTS.md", ["entry", "controls"]],
    ["THIRD_PARTY_NOTICES.md", ["resources"]],
    [desktop + "README.md", ["resources", "structure"]],
    [structure, ["entry", "structure", "controls"]],
    [desktop + "library.json", ["caller", "resources"]],
    [desktop + "codex.json", ["resources"]],
    [desktop + "scripts/library.mjs", ["caller", "resources", "controls"]],
    [desktop + "src-tauri/icons/icon.png", ["resources"]],
    ["tools/review-markers.json", ["controls"]],
    [desktop + "package-lock.json", ["identity", "controls", "caller"]],
    [desktop + "src-tauri/Cargo.lock", ["identity", "controls", "caller"]],
    [desktop + "index.html", ["caller"]],
    ["tools/engine_pins.mjs", ["identity", "controls"]],
    [".github/scripts/safety-scan.mjs", ["identity", "controls"]],
    [".github/workflows/checks.yml", ["controls"]],
  ]) {
    const result = route([file]);
    assert.ok(result.code, file);
    for (const reader of readers) assert.ok(result.review.readers[file]?.includes(reader), file + " " + reader);
  }
  assert.equal(route(["README.md", web]).coverage, true);
  for (const name of ["docs/fixtures/guide.md", "docs/expected/work.md", "docs/example.test.md"]) {
    const result = route([name]);
    assert.ok(result.controls && result.code, name);
  }
  assert.equal(route([host]).native, true);
  assert.equal(route([desktop + "src/main.test.tsx"]).coverage, false);
  assert.equal(route([desktop + "src/deep/entry.ts"]).coverage, true);
  for (const [file, expected] of [
    ["docs/examples/maintenance-access/reconciliation/WORKFLOW.md", ["IF-12"]],
    [desktop + "scripts/method-reuse.mjs", ["IF-09", "IF-11", "IF-12", "IF-13"]],
    [desktop + "scripts/method-reuse.test.mjs", ["IF-09", "IF-11", "IF-12", "IF-13"]],
    ["tools/conversation_upgrade.py", ["IF-01", "IF-02", "IF-03", "IF-08", "IF-09", "IF-13", "IF-18", "IF-19", "IF-21", "IF-22"]],
    ["tools/test_native_window.py", ["IF-08", "IF-18", "IF-19", "IF-21", "IF-22"]],
    ["tools/conversation_upgrade.mjs", ["IF-01", "IF-02", "IF-03", "IF-08", "IF-09", "IF-13"]],
    ["tools/conversation_probe.rs", ["IF-01", "IF-02", "IF-03", "IF-08", "IF-09", "IF-13"]],
    ["tools/workflow_probe.rs", ["IF-03", "IF-09", "IF-12", "IF-13"]],
    ["tools/workflow_receipt.py", ["IF-03", "IF-08", "IF-09", "IF-12", "IF-13"]],
    [desktop + "scripts/workflow-receipt.mjs", ["IF-03", "IF-09", "IF-11", "IF-12", "IF-13"]],
    [desktop + "scripts/patch-receipt.mjs", ["IF-03", "IF-09", "IF-11", "IF-13"]],
    [desktop + "scripts/receipt.config.mjs", ["IF-12"]],
    [desktop + "scripts/return.test.mjs", ["IF-09", "IF-11", "IF-13"]],
    [desktop + "src/study/addressing.test.tsx", ["IF-09", "IF-13"]],
    [desktop + "src/history.tsx", ["IF-09", "IF-11", "IF-12", "IF-13"]],
  ]) {
    const result = route([file]);
    assert.ok(result.code && result.controls && !result.native);
    if (file.endsWith("WORKFLOW.md")) {
      assert.ok(result.review.reasons.authority.some(reason => reason.path === file));
      assert.ok(result.review.reasons.checks.some(reason => reason.path === file));
    }
    assert.equal(result.coverage, file.endsWith("/history.tsx"));
    assert.deepEqual(result.review.uncertainty, []);
    for (const id of expected) {
      assert.ok(result.review.reasons.interfaces.some(row => row.cause === id), file + " " + id);
    }
  }
  for (const path of ["docs/examples/maintenance-access/case.json", "tools/maintenance/compare.mjs",
    "tools/maintenance/package.json", "tools/maintenance/package-lock.json"]) {
    const result = route([path]);
    assert.ok(result.code && result.controls && !result.coverage);
    assert.ok(result.review.readers[path].includes("controls"));
    assert.ok(result.review.reasons.checks.some(row => row.path === path));
    assert.deepEqual(result.review.uncertainty, []);
  }
  for (const file of ["main.tsx", "Study.tsx", "scratchpad.css", "study.test.tsx"]) {
    const result = route([desktop + "src/study/" + file]);
    assert.ok(result.code && result.controls);
    assert.equal(result.coverage, ["main.tsx", "Study.tsx"].includes(file));
    assert.deepEqual(result.review.uncertainty, []);
    for (const id of ["IF-14", "IF-15", "IF-16", "IF-17"]) {
      assert.ok(result.review.reasons.interfaces.some(reason => reason.cause === id));
    }
  }
  for (const input of ["work/src/index.ts", "work/src/nested/unit.ts", "work/tests/alternatives.test.ts",
    "work/package.json", "work/tsconfig.json"]) {
    const result = route([desktop + input]);
    assert.equal(result.coverage, input.startsWith("work/src/"), input);
    assert.ok(result.code && result.controls && result.review.required);
    assert.ok(result.review.reasons.interfaces.some((row) => row.cause === "IF-14"));
    assert.ok(result.review.reasons.consequential.some((row) => row.cause === "MOD-05"));
    const configured = result.review.reasons.checks.some(row => row.cause === "check, fixture, configuration or embedded test");
    assert.equal(configured, input.endsWith(".json") || input.endsWith(".test.ts"), input);
    assert.deepEqual(result.review.uncertainty, []);
  }
});

test("five referrals are observable separately, with overlapping reasons and when removed", () => {
  const scope = "execution/PKG-01/DEL-01-06/ScopeOfWork.md";
  const cases = [
    ["checks", desktop + "src/entry.test.tsx", "expect(name).toBe(value)"],
    ["checks", "tools/fixtures/expected.json", "42"],
    ["checks", "tools/source_tokens.mjs", "change detection"],
    ["checks", ".github/workflows/checks.yml", "omit verification"],
    ["checks", web, "it.skip('case', run)"],
    ["checks", web, "// @ts-ignore -- vendor declarations differ"],
    ["checks", web, "// ESLINT-DISABLE-NEXT-LINE -- old vendor stubs"],
    ["checks", web, "it.runIf(false)('case', run)"],
    ["checks", desktop + "vite.config.ts", "new config"],
    ["interfaces", structure, "dependency departure"],
    ["interfaces", desktop + "src/workflows.ts", "change routed companion"],
    ["interfaces", desktop + "src-tauri/permissions/engine.toml", "change generated commands"],
    ["scope", scope, "AC-001"],
    ["scope", scope, "Change only a factual paragraph"],
    ["consequential", web, "changed caller"],
    ["authority", "CLAUDE.md", "new rule"],
    ["authority", "init-prompt.md", "role"],
  ];
  for (const [trigger, name, body] of cases) {
    const { review } = route([name], new Map([[name, body]]));
    assert.ok(review.reasons[trigger].some((e) => e.path === name), name + " " + trigger);
    assert.deepEqual(route(["README.md"]).review.reasons[trigger], []);
    if (name === web && trigger === "checks") {
      assert.ok(review.reasons.checks.some((e) => e.cause.includes("selection")));
      assert.deepEqual(route([name]).review.reasons.checks, []);
    }
  }
  const yaml = route([scope.replace("ScopeOfWork.md", "deliverable.yaml")]);
  assert.deepEqual(yaml.review.reasons.scope, []);
  const overlap = route([desktop + "package.json"]).review.reasons;
  for (const type of ["checks", "consequential", "interfaces"]) assert.ok(overlap[type].length);
  for (const [path, id] of [
    [desktop + "src/workflows.ts", "IF-04"], ["THIRD_PARTY_NOTICES.md", "IF-20"],
    [desktop + "README.md", "IF-18"], [desktop + "src-tauri/build.rs", "IF-01"],
    [desktop + "src-tauri/tauri.conf.json", "IF-16"], [desktop + "src-tauri/Cargo.toml", "IF-13"],
    [desktop + "src-tauri/tests/smoke.rs", "IF-09"], [desktop + "src-tauri/tests/smoke.rs", "IF-12"],
  ]) assert.ok(route([path]).review.reasons.interfaces.some((r) => r.cause === id), path + " " + id);
});

test("every real root has an independent reason and the ordinary fixture still requires review", () => {
  const real = ["src-tauri/src/lib.rs", "library.json", "src-tauri/Cargo.lock", "package.json", "work/decision.ts",
    "src/App.tsx", "src-tauri/src/main.rs"];
  assert.equal(Object.keys(moduleInputs).length, real.length);
  for (const [index, input] of real.entries()) {
    const expected = "MOD-0" + (index + 1);
    const result = route([desktop + input]);
    assert.ok(result.review.reasons.consequential.some((r) => r.cause === expected), expected);
  }
  const interfaces = readStructure(root);
  for (const [name, flagged] of [["ordinary", false], ["sensitive", true]]) {
    const sample = reviewFor([desktop + name + "/input.ts"], interfaces, new Map(), { unit: ["sensitive/"] });
    assert.equal(sample.required, true);
    assert.equal(sample.reasons.consequential.length, Number(flagged));
  }
});

test("real Git history preserves removals, moves, changed markers and exact push bases", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "app-route-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=test@example.invalid",
    "-c", "core.hooksPath=/dev/null", "-c", "commit.gpgSign=false", ...args], { cwd: dir, encoding: "utf8" }).trim();
  const commit = () => {
    git("add", ".");
    git("commit", "-qm", "Vary an input");
    return git("rev-parse", "HEAD");
  };
  git("init", "-q", "-b", "main");
  const manifest = desktop + "package.json";
  for (const file of [web, host, manifest, structure]) mkdirSync(dirname(join(dir, file)), { recursive: true });
  copyFileSync(join(root, structure), join(dir, structure));
  for (const name of [web, host, manifest]) writeFileSync(join(dir, name), "initial\n");
  const base = commit();
  git("switch", "-qc", "example");
  renameSync(join(dir, manifest), join(dir, "README.md"));
  rmSync(join(dir, host));
  const moved = commit();
  const push = { GITHUB_EVENT_NAME: "push", GITHUB_EVENT_BEFORE: base, GITHUB_SHA: moved };
  const result = classifyFromEnv(push, dir);
  assert.deepEqual(new Set(result.files), new Set([manifest, host, "README.md"]));
  assert.ok(result.code && result.controls && result.coverage && result.native && result.review.required);
  assert.ok(result.review.reasons.interfaces.some((r) => r.path === manifest));
  writeFileSync(join(dir, web), "// @ts-expect-error -- fixture declarations differ\ninitial\n");
  const head = commit();
  const changed = classifyFromEnv({ ...push, GITHUB_EVENT_BEFORE: moved, GITHUB_SHA: head }, dir);
  assert.equal(changed.base, moved);
  assert.deepEqual(changed.files, [web]);
  assert.ok(changed.review.reasons.checks.some((r) => r.path === web));
  const pr = classifyFromEnv({ GITHUB_EVENT_NAME: "pull_request", GITHUB_BASE_SHA: base, GITHUB_SHA: head }, dir);
  assert.equal(pr.base, base);
  assert.ok(pr.files.includes(manifest));
  assert.throws(() => classifyFromEnv(push, dir), /checkout/);
  full(classifyFromEnv({ ...push, GITHUB_SHA: head, GITHUB_EVENT_BEFORE: "f".repeat(40) }, dir));
});

test("each reader and review reason follows its own input even when another rule selects the same job", () => {
  const pinned = ["package.json", "package-lock.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock"];
  const config = ["src-tauri/tauri.conf.json", "src-tauri/tauri.release.conf.json",
    "src-tauri/capabilities/default.json", "src-tauri/permissions/engine.toml"];
  const docs = ["AGENTS.md", "CLAUDE.md", "init-prompt.md", "docs/PRD.md"];
  const named = ["execution/PKG-03/DEL-03-04/deliverable.yaml", "execution/PKG-03/DEL-03-02/deliverable.yaml",
    "execution/PKG-01/DEL-01-06/deliverable.yaml", "execution/PKG-01/DEL-01-08/deliverable.yaml"];
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  const examples = [...config, "codex.json", "work/decision.ts", "src-tauri/tests/smoke.rs", "src/new/logic.ts", "src-tauri/src/new.rs"];
  const inputs = new Set([...tracked, ...examples.map((path) => desktop + path)]);
  const results = new Map([...inputs].map((path) => [path, route([path])]));

  function required(path, readers, reasons = [], modules = [], interfaces = []) {
    const result = results.get(path);
    assert.ok(result, "missing probe " + path);
    for (const name of readers) {
      assert.ok(result.review.readers[path]?.includes(name), path + " lost reader " + name);
      if (name === "controls") assert.ok(result.controls && result.code, path + " lost control checks");
    }
    for (const name of reasons) {
      assert.ok(result.review.reasons[name].some((row) => row.path === path), path + " lost " + name);
    }
    for (const [group, expected] of [["consequential", modules], ["interfaces", interfaces]]) {
      const found = result.review.reasons[group].map((r) => r.cause);
      for (const id of expected) assert.ok(found.includes(id), path + " lost " + id);
    }
  }

  for (const path of inputs) {
    if (path.startsWith(desktop)) required(path, ["structure", "controls"]);
    if (path.startsWith("execution/")) required(path, ["entry", "controls"]);
    if (path.startsWith("execution/_Decomposition/")) required(path, [], ["scope", "authority"]);
    if (path.endsWith("/ScopeOfWork.md")) required(path, [], ["scope"]);
    if (path.startsWith("tools/") || path.startsWith(".github/")) required(path, ["controls"], ["checks"]);
    if (path.startsWith(".github/workflows/")) required(path, [], ["authority"]);
    if (path.startsWith(desktop + "src/")) {
      required(path, ["caller"], [], ["MOD-06"], ["IF-09", "IF-12"]);
      if (path.includes(".test.") || path.endsWith("/test-setup.ts")) required(path, [], ["checks"]);
    }
    if (path.startsWith(desktop + "src-tauri/src/")) required(path, [], ["checks"], ["MOD-07"], ["IF-08"]);
    if (path.startsWith(desktop + "scripts/")) required(path, ["resources"], ["checks"], [], ["IF-20"]);
    if (path.startsWith(desktop + "licenses/") || path.startsWith(desktop + "src-tauri/icons/")) {
      required(path, ["resources"], [], ["MOD-07"], ["IF-20"]);
    }
  }
  for (const path of docs) required(path, [], ["authority"]);
  for (const path of named) required(path, ["entry"], ["checks"]);
  required("docs/PRD.md", [], ["scope"]);
  required("AGENTS.md", ["entry", "controls"]);
  required("THIRD_PARTY_NOTICES.md", ["resources", "controls"], [], [], ["IF-20"]);
  required(structure, ["structure"], ["interfaces"]);
  for (const path of ["tools/check_structure.py", "tools/check_web.mjs"]) required(path, ["structure"]);
  required("tools/test_project_entry.py", ["entry"]);
  for (const name of ["engine_commands.py", "engine_pins.py", "engine_pins.mjs", "engine_pins.d.mts",
    "test_engine_identity.py", "test_engine_pins.py", "verify_engine.py"]) required("tools/" + name, ["identity"]);
  required(".github/scripts/safety-scan.mjs", ["identity"]);

  for (const file of pinned) {
    required(desktop + file, ["identity", "caller"], ["checks"], ["MOD-01", "MOD-03", "MOD-04"],
      ["IF-01", "IF-02", "IF-03", "IF-08", "IF-09", "IF-10", "IF-11", "IF-12", "IF-13", "IF-19"]);
  }
  for (const file of config) required(desktop + file, ["resources"], ["checks"], ["MOD-03", "MOD-07"]);
  for (const file of ["tsconfig.json", "vite.config.ts"]) required(desktop + file, ["caller"], ["checks"]);
  for (const file of ["library.mjs", "workflow-choice.mjs", "workflow-choice.test.mjs"]) {
    required(desktop + "scripts/" + file, ["caller"]);
  }
  required(desktop + "README.md", ["resources"], [], [], ["IF-18"]);
  for (const name of ["bundle-check", "resources", "resource-check", "resources.test"]) {
    required(desktop + "scripts/" + name + ".mjs", ["resources", "controls"], ["checks"], [],
      ["IF-01", "IF-04", "IF-10", "IF-20"]);
  }
  required(desktop + "library.json", ["resources", "caller"], [], ["MOD-02"], ["IF-04", "IF-18", "IF-20"]);
  required(desktop + "codex.json", ["resources"], [], ["MOD-01"], ["IF-01", "IF-18", "IF-20"]);
  required(desktop + "src-tauri/build.rs", ["resources"], ["checks"], ["MOD-07"], ["IF-01", "IF-04", "IF-18", "IF-20"]);
  required(desktop + "src-tauri/permissions/engine.toml", ["identity"], [], ["MOD-04"], ["IF-09", "IF-19", "IF-22"]);
  required(desktop + "scripts/safety-scan.test.mjs", ["identity", "controls"], ["checks"]);
  required("tools/native_window.py", ["controls"], ["checks"], [], ["IF-01", "IF-18", "IF-19"]);
  required(desktop + "src-tauri/tests/smoke.rs", [], ["checks"], [], ["IF-09", "IF-12"]);
  required(desktop + "src/pin.test.ts", ["identity"], [], [], ["IF-21"]);
  required(desktop + "index.html", ["caller"], [], ["MOD-06"], ["IF-16"]);
  for (const file of ["agent.ts", "App.tsx", "main.tsx", "connect.ts", "agent.test.tsx", "attention.test.tsx",
    "entry.test.tsx", "project-entry.test.tsx"]) {
    required(desktop + "src/" + file, ["caller"], [], ["MOD-06"], ["IF-15"]);
  }
  for (const file of ["agent.ts", "main.tsx", "connect.ts"]) {
    required(desktop + "src/" + file, [], [], [], ["IF-13"]);
  }
  required(desktop + "src/connect.ts", [], [], [], ["IF-16"]);
  for (const file of ["src/agent.ts", "src/study/Contribution.tsx", "src/study/Reply.tsx",
    "src/study/passages.ts", "src/study/contribution.test.tsx", "work/src/index.ts", "scripts/check-study.mjs"]) {
    required(desktop + file, ["controls"], [], [], ["IF-17"]);
  }
  required(desktop + "work/decision.ts", [], [], ["MOD-05"]);
  for (const name of ["package.json", "tsconfig.json"]) {
    required(desktop + "work/" + name, ["controls"], ["checks"], ["MOD-05"], ["IF-14"]);
  }
  for (const name of ["check-alternatives.mjs", "check-alternatives.test.mjs"]) {
    required(desktop + "scripts/" + name, ["controls"], ["checks"], [], ["IF-14"]);
  }
  required(host, [], [], [], ["IF-07", "IF-12", "IF-18", "IF-19", "IF-22"]);
});
