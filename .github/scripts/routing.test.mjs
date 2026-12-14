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
  const real = ["codex.json", "library.json", "src-tauri/Cargo.lock", "package.json", "work/decision.ts",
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
