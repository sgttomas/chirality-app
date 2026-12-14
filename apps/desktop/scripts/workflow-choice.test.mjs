// @vitest-environment node
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it } from "vitest";

import { basis, verify } from "./workflow-choice.mjs";

const recording = "node_modules/@chirality/engine-ui/src/testing/engine-data/workflow_turn.json";
const desktop = fileURLToPath(new URL("../", import.meta.url));
let project;

function commit() {
  execFileSync("git", ["add", "."], { cwd: project });
  execFileSync("git", [
    "-c", "user.name=Example", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false",
    "-c", "core.hooksPath=/dev/null", "commit", "--allow-empty", "-qm", "Test fixture",
  ], { cwd: project });
}

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), "workflow choice "));
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: project });
  writeFileSync(join(project, ".gitignore"), "node_modules/\n");
  copyFileSync(join(desktop, "library.json"), join(project, "library.json"));
  mkdirSync(dirname(join(project, recording)), { recursive: true });
  copyFileSync(join(desktop, recording), join(project, recording));
  commit();
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

function example() {
  const origin = basis(project);
  const local = "/work/run/project/.chirality/workflows/estimate/WORKFLOW.md";
  const supplied = `/example/${origin.library}/workflows/estimate/WORKFLOW.md`;
  const initial = ["Read estimate (Project)", `Read software-decomp (${origin.library})`];
  const previews = [
    { source: origin.library, marker: "Start from the comparable job.", sends: 0 },
    { source: "Project", marker: "List the parts, then cost each.", sends: 0 },
  ];
  const choices = ["Project", origin.library].flatMap((first) =>
    [["Project", local], [origin.library, supplied]].map(([chosen, workflow]) =>
      ({ first, chosen, initial, previews, command: "start_thread", project: "project-1", workflow })));
  return {
    basis: origin,
    observations: [
      { entry: "/src/main.tsx", scene: "firstUse", control: "Sign in" },
      ...choices,
      { history: "recorded", workflow: local },
      { history: "omitted", workflow: null },
    ],
  };
}

it("rejects stale evidence even across two commits of the same tree", () => {
  const report = example();
  verify(report, project);
  const tree = execFileSync("git", ["show", "-s", "--format=%T", "HEAD"], { cwd: project, encoding: "utf8" }).trim();
  expect(report.basis.tree).toBe(tree);
  commit();
  const next = basis(project);
  expect(next.tree).toBe(report.basis.tree);
  expect(next.commit).not.toBe(report.basis.commit);
  expect(() => verify(report, project)).toThrow(/checkout/);
  verify(example(), project);
});

it("rejects a mismatched tree or changed input at the same commit", () => {
  const report = example();
  expect(() => verify({ ...report, basis: { ...report.basis, tree: "other" } }, project)).toThrow(/checkout/);
  const missing = structuredClone(report);
  delete missing.basis.tree;
  expect(() => verify(missing, project)).toThrow(/checkout/);
  writeFileSync(join(project, "library.json"), "{}");
  expect(() => verify(report, project)).toThrow(/clean checkout/);
});

it("checks the installed recording even though Git ignores dependencies", () => {
  const report = example();
  writeFileSync(join(project, recording), "{}");
  expect(() => verify(report, project)).toThrow(/recording changed/);
});

it("rejects a change to the installed Engine UI with the same recording", () => {
  const file = join(project, "node_modules/@chirality/engine-ui/caller.ts");
  writeFileSync(file, "export const current = true;");
  const report = example();
  verify(report, project);
  writeFileSync(file, "export const current = false;");
  expect(() => verify(report, project)).toThrow(/checkout/);
});

it("rejects missing observations, duplicated choices, wrong addresses and invented history", () => {
  const report = example();
  const rows = report.observations;
  expect(() => verify({}, project)).toThrow();
  expect(() => verify({ ...report, observations: rows.slice(1) }, project)).toThrow(/Incomplete/);
  for (const [index, change] of [
    [1, { initial: [] }], [1, { previews: rows[1].previews.toReversed() }],
    [2, { previews: rows[2].previews.map((preview) => ({ ...preview, sends: 1 })) }],
    [1, rows[2]], [2, { project: "other" }], [3, { workflow: "other" }], [6, { workflow: rows[1].workflow }],
  ]) {
    const observed = structuredClone(report);
    Object.assign(observed.observations[index], change);
    expect(() => verify(observed, project)).toThrow(/observation/);
  }
});
