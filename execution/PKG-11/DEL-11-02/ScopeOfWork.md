---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-11-02
package_id: PKG-11
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-167, SOW-168, SOW-169, SOW-170, SOW-171]
package_objective_refs: [OBJ-016]
---

# DEL-11-02 · Keep verification proportionate

## Purpose and Objective Traceability

Make the evidence needed for a change visible at the revision being integrated. The
verification rules in AGENTS.md apply even when the change is small or a hosted run
ends early.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — Change routing, safety and project checks, hosted and nightly jobs, negative controls and recovery instructions.

Routing selects work. Reviewers assess the results. The integration owner manages
holds and recovery. A green job alone establishes neither usefulness nor permission
to load a frontend.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Every route must account for the inputs, obligations and missing evidence that could change the integration decision.
- **AC-001** — Every route identifies the compared revisions and selection reason, scans tracked material for conflict markers, private state, credentials and forbidden inputs, and runs the binding, warrant and routing checks with pinned tools. Every tracked path has a disposition. Product files have one module under the declared dependency order.
- **AC-002** — Ordinary documentation keeps the short route. Production inputs, relevant verification changes and uncertainty exercise the pinned sources, core tests, type checks, both builds, browsers and coverage reporting. Unknown changes, integration controls and the full nightly exercise the server restart and desktop selection layers.
- **AC-003** — On every route the project check validates registered localities, consumer needs, supplier evidence targets and code and check pointers. A changed path leads to affected scopes and consumers. Missing or ambiguous bindings are reported.
- **AC-004** — On every route each required harness step has a reason grounded in a specific acceptance criterion. The workflow, justification and actual inputs agree, including inputs read from documentation.
- **AC-005** — The reviewer has evidence by use at the examined head and advisory changed-line coverage with gaps and removals visible. Independent review examines affected criteria, interfaces and callers. A failed check or missing required result remains outstanding.
- **AC-006** — Main and nightly failures, cancellations, timeouts and missing reports remain actionable. Scheduling, time budgets, holds and recovery follow the main-health rules. An interrupted run cannot excuse missing evidence.

## Production and Verification Method — Praxeology

Use disposable changes to test the controls themselves. Compare the commands
actually reached with the intended route. Keep hosted results and any unobserved
desktop or practitioner work distinct.

- **VER-001** — Executable check. Compare both sides of a rename at the event revision. Check tool and lock agreement, then compare tracked paths with the declared inventory. Try forbidden files, an unowned path, overlapping product roots and a reversed dependency. Require detection on the short route too.
- **VER-002** — Executable check. Compare the selected and executed commands for prose, a Skill, host patch, dependency or build change, check change, unknown input and failed comparison. Challenge a skipped browser, failing child command and absent nightly exercise. Require full work or a visible failure where classification is uncertain.
- **VER-003** — Comparison with a named reference. Reconcile the register and scope ledger with both files in each locality and the tracked source tree. Follow a shared patch into both scopes and their consumers. Break an ID, supplier criterion, need condition and check path separately. Require each defect to be detected.
- **VER-004** — Executable check. Resolve each required harness step’s warrant to an existing criterion. Remove a justification, cite a missing criterion, omit a documented input and bypass a required invocation in separate fixtures. Require each defect to be detected. Judgment by the independent reviewer. Compare what the command exercises with the cited criterion.
- **VER-005** — Judgment by the integration owner. Match the review and local exercise to the actual head. Inspect changed and deleted behavior, unavailable measurements and each affected MustHold against provider and callers. For high-consequence work check the reviewer’s own decisive comparison. Try a stale result and a missing required check.
- **VER-006** — Executable check. Only a scheduled run whose latest completed nightly passed at the current head may skip. Try a later failure or cancellation, a changed head and manual dispatch. Challenge reporting with a missing report. Judgment by the integration owner. Check main runs and open reports against the six-minute harness and ten-minute nightly budgets excluding queuing. Rehearse a regression hold, diagnosed interruption and verified recovery.

## Governing Values and Decisions — Axiology

Reduce repeat time for ordinary documentation without weakening safety, obscuring a
failed comparison or skipping dependent work.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-016 | REQ-001 | AC-001 | VER-001 | Tracked inventory, module assignments and detected violations |
| OUT-001 | OBJ-016 | REQ-001 | AC-002 | VER-002 | Route decisions, commands reached and propagated failures |
| OUT-001 | OBJ-016 | REQ-001 | AC-003 | VER-003 | Register coverage, consumer trace and rejected broken references |
| OUT-001 | OBJ-016 | REQ-001 | AC-004 | VER-004 | Step-to-criterion comparisons and negative controls |
| OUT-001 | OBJ-016 | REQ-001 | AC-005 | VER-005 | Reviewed revision, use evidence, coverage limits and unresolved findings |
| OUT-001 | OBJ-016 | REQ-001 | AC-006 | VER-006 | Scheduling decisions, run identities, elapsed times, reporting gaps and recovery evidence |
