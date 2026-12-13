import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

import { digest as treeDigest } from "./library.mjs";

const desktop = fileURLToPath(new URL("../", import.meta.url));
const recording = "node_modules/@chirality/engine-ui/src/testing/engine-data/workflow_turn.json";
const recordingHash = "b51b226a7163ee6a40b4e3ad2f2417789bc34b8f171f59bc71db6e8d684c4fd8";
const json = (path) => JSON.parse(readFileSync(path, "utf8"));

export function basis(directory) {
  const git = (...args) => execFileSync("git", args, { cwd: directory, encoding: "utf8" }).trim();
  assert.equal(git("status", "--porcelain", "--untracked-files=all"), "", "Evidence needs a clean checkout");
  const digest = createHash("sha256").update(readFileSync(join(directory, recording))).digest("hex");
  assert.equal(digest, recordingHash, "Engine recording changed");
  return {
    commit: git("rev-parse", "HEAD"),
    tree: git("rev-parse", "HEAD^{tree}"),
    library: json(join(directory, "library.json")).tag,
    engineUi: treeDigest(join(directory, "node_modules/@chirality/engine-ui"), (name) => name === "node_modules"),
    fixture: { name: "workflow_turn", sha256: digest },
    synthetic: ["first-use scene", "signed-in state", "second project", "Library methods", "omitted history choice"],
  };
}

function checkObservations(rows, library) {
  const paths = new Map([
    ["Project", "/work/run/project/.chirality/workflows/estimate/WORKFLOW.md"],
    [library, `/example/${library}/workflows/estimate/WORKFLOW.md`],
  ]);
  const expected = [
    { entry: "/src/main.tsx", scene: "firstUse", control: "Sign in" },
    { history: "recorded", workflow: paths.get("Project") },
    { history: "omitted", workflow: null },
  ];
  const initial = ["Read estimate (Project)", `Read software-decomp (${library})`];
  const previews = [
    { source: library, marker: "Start from the comparable job.", sends: 0 },
    { source: "Project", marker: "List the parts, then cost each.", sends: 0 },
  ];
  for (const first of paths.keys()) {
    for (const [chosen, workflow] of paths) {
      expected.push({ first, chosen, initial, previews, command: "start_thread", project: "project-1", workflow });
    }
  }
  assert.equal(rows.length, expected.length, "Incomplete workflow observations");
  return expected.map((row) => {
    const observation = rows.find((actual) => isDeepStrictEqual(actual, row));
    assert.ok(observation, "Missing or incorrect observation");
    return observation;
  });
}

export function verify(report, directory = desktop) {
  assert.deepStrictEqual(report.basis, basis(directory), "Evidence does not match this checkout");
  return checkObservations(report.observations, report.basis.library);
}

function exercise() {
  const start = basis(desktop);
  const temp = mkdtempSync(join(tmpdir(), "app-choice-"));
  try {
    const output = join(temp, "vitest.json");
    execFileSync(process.execPath, [
      join(desktop, "node_modules/vitest/vitest.mjs"), "run", "src/entry.test.tsx", "src/workflow-choice.test.tsx",
      "--reporter=json", "--outputFile", output,
    ], { cwd: desktop, env: { ...process.env, CODEX_HOME: join(temp, "home") }, stdio: ["ignore", 2, 2] });
    const result = json(output);
    assert.ok(result.success, "Workflow exercise failed");
    const observations = result.testResults.flatMap((file) => file.assertionResults.map((test) => {
      assert.equal(test.status, "passed", test.title);
      return test.meta.observation;
    }));
    return { basis: start, observations: verify({ basis: start, observations }) };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.log(JSON.stringify(exercise(), null, 2));
  } else if (args.length === 2 && args[0] === "--verify") {
    verify(json(args[1]));
    console.log("Workflow evidence matches this checkout and recording.");
  } else {
    throw new Error("Usage: node scripts/workflow-choice.mjs [--verify <evidence.json>]");
  }
}
