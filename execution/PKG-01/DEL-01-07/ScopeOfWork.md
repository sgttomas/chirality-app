---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-01-07
package_id: PKG-01
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-123, SOW-127, SOW-128, SOW-129, SOW-130, SOW-131, SOW-132, SOW-134, SOW-135]
package_objective_refs: [OBJ-012]
---

# DEL-01-07 · Run the checks where they count

## Purpose and Objective Traceability

Integrate the approved routes, preserve current required checks, repeat on main and exercise failure handling, including disarming existing queues.

A maintainer needs the same answer about a change before and after integration. A failure on main must reach the person deciding what can land.

[PKG-01 · Engineering verification](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

Hosted jobs run the selected local commands. The App integrator owns landing order and disarming. The owner retains changes to required checks, permissions, settings and review policy.

- **OUT-001** — CI wiring, main-health rehearsal and operating instructions.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Preserve the hosted minimum, independent examination and protection of main. Exercise new wiring only within actual authority under H1.
- **AC-001** — Every approved route runs safety and all applicable readers and justified steps. The code route preserves typecheck and builds. New units cannot be skipped by cached output.
- **AC-002** — Report advisory coverage, require the caller and keep mutation opt-in locally. Bind each result to its revision. Measure the hosted paths against the project budgets. Every PR retains independent review.
- **AC-003** — Pushes recheck main. Manual full runs always run. A scheduled run can skip only if the most recently finished nightly run passed and verified the current main head.
- **AC-004** — Report failed and interrupted main runs. Disarm queued work under a hold. Regressions and suspected violations hold all but reviewed repairs or reverts. Scope diagnosed interruptions by missing required evidence and dependent work. Unknown exposure holds all.

## Production and Verification Method — Praxeology

Compare proposed and existing steps on the same diffs. Use local simulations for failure and disarming. Observe approved jobs separately at their actual commits. Review workflow permissions and build-unit cache keys before any move.

- **VER-001** — Comparison with a named reference. Compare selected commands, inputs and observed hosted jobs at the tested commit with DEL-01-03 routes and the existing harness minimum. Exercise cold, warm, mixed-root and removed-unit fixtures. Break a required command and verify failure reaches the job.
- **VER-002** — Executable check. Substitute a missed line and a broken selection separately. Require a coverage warning for the first and a failure for the second. Verify the fixed mutation trial is available explicitly and excluded from routine discovery. Check regression-suite selection for control changes and full runs. Compare review referrals across all hosted routes, including an ordinary documentation change. Reject a route that would permit a merge without independent review. Reject a caller result from a different head, tree or fixture even when all reported requests agree.
- **VER-003** — Executable check. Verify a recheck for every push to main. Exercise scheduled and manual dispatch after a pass, after a later failure at the same head, with missing markers, no prior run and a changed head. Require a run for every manual dispatch and every case lacking a most recent completed pass for this head. Compare the tested commit with the checkout and summary.
- **VER-004** — Judgment by an independent reviewer with the App integrator. Rehearse both failures with simulated issues, armed PRs, overlapping changes and a repair. Confirm the report target, disarm result, blocked normal merge and recovery. Distinguish an optional interruption from missing mandatory evidence, uncertain exposure and a later pass missing the affected range. Inspect hosted permissions separately. Keep disarming with the integrator where automation lacks authority.

## Governing Values and Decisions — Axiology

Prefer fast, targeted PR runs. Keep slower work on an accountable route with no reduction of checks or review.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-012 | REQ-001 | AC-001 | VER-001 | Commit, route, cache inputs and job outcomes |
| OUT-001 | OBJ-012 | REQ-001 | AC-002 | VER-002 | Executed commands, revision markers and review referrals |
| OUT-001 | OBJ-012 | REQ-001 | AC-003 | VER-003 | Schedule decisions and full-suite evidence |
| OUT-001 | OBJ-012 | REQ-001 | AC-004 | VER-004 | Queue transitions and actual authority limits |
