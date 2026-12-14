import assert from "node:assert/strict";
import { test } from "node:test";
import { decideNightlyRun, extractVerifiedShaFromJobs, selectLatestCompletedRun } from "./nightly-should-run.mjs";

const head = "a".repeat(40);
const prior = "b".repeat(40);
const success = {
  status: "completed", conclusion: "success", id: 4, head_branch: "main",
  head_sha: head, updated_at: "2026-12-01T01:00:00Z",
};
const failed = { ...success, id: 3, conclusion: "failure", updated_at: "2026-12-01T02:00:00Z" };

function decision(runs, testedSha, eventName = "schedule", headSha = head) {
  return decideNightlyRun({ eventName, headSha, runs, testedSha, currentRunId: 7 }).run;
}

test("manual dispatch always runs, schedule needs the last finished pass for the live tree", () => {
  for (const [runs, marker, scheduled] of [
    [[], head, true], [[success], head, false], [[success], prior, true], [[success], null, true],
    [[success], undefined, true], [[success, failed], head, true], [[failed, success], head, true],
    [[success, { ...failed, head_branch: "topic" }], head, false],
    [[success, { ...failed, status: "in_progress" }], head, false],
    [[success, { ...failed, id: 7 }], head, false], [[{ ...failed, conclusion: "cancelled" }], head, true],
  ]) {
    assert.equal(decision(runs, marker), scheduled);
    assert.equal(decision(runs, marker, "workflow_dispatch"), true);
  }
  assert.equal(decision([success], head, "schedule", prior), true);
  assert.equal(decision([success], head, "schedule", ""), true);
  assert.equal(selectLatestCompletedRun({ currentRunId: 7, runs: [failed, success] }).id, failed.id);
});

test("only the full job's successful, unambiguous revision marker counts", () => {
  const marker = { name: "Tested commit " + head, conclusion: "success" };
  const skip = { name: "Skipped (verified " + head + ")", conclusion: "success" };
  const job = { name: "nightly", conclusion: "success", steps: [marker] };
  const from = (...steps) => extractVerifiedShaFromJobs([{ ...job, steps }]);
  assert.equal(from(marker), head);
  assert.equal(from(skip), head);
  assert.equal(from({ ...marker, conclusion: "failure" }), null);
  assert.equal(from({ ...marker, name: "Tested commit " + prior }, skip), null);
  assert.equal(extractVerifiedShaFromJobs([{ ...job, name: "other" }]), null);
  assert.equal(extractVerifiedShaFromJobs([{ ...job, conclusion: "failure" }]), null);
  assert.equal(from({ ...marker, name: "Tested commit " + head.slice(0, 8) }), null);
  assert.equal(from(), null);
});
