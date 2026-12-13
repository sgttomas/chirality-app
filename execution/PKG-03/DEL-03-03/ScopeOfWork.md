---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-03-03
package_id: PKG-03
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-031, SOW-033, SOW-034, SOW-035, SOW-036, SOW-037, SOW-117]
package_objective_refs: [OBJ-002, OBJ-011]
---

# DEL-03-03 · Identify delegated work

## Purpose and Objective Traceability

Exercise assignment and subagent lineage, attribution, approvals and control through the existing supplier paths.

A person directing several threads needs to know who spoke and which work an intervention can affect. This exercises the two distinct delegation relationships in PRD §4.

[PKG-03 · Agent work and methods](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

An assigned thread has an assigner. A supplier subagent has a starting thread. Message origin, the person currently viewing the work and the target of an action can all differ.

- **OUT-001** — Recorded assignment and subagent comparisons.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Exercise both relationships and the supported controls through the public Engine interface. Preserve the identity of each sender, request and turn.
- **AC-001** — The person can distinguish their own message from each brief, inter-thread message and report. Each assignment and subagent retains the right origin.
- **AC-002** — The person can open and follow both kinds of work wherever supported. Replies and approvals stay with the intended request.
- **AC-003** — Stop affects only the supported target. Missing controls and missing history remain explicit limits.

## Production and Verification Method — Praxeology

Use Engine-produced assignment and subagent examples. Mark constructed variations and missing recordings. Compare a fresh return after each relevant view change. A live claim requires a corresponding witness.

- **VER-001** — Comparison with a named reference. Compare rendered threads and message attribution with the independent Engine recording IDs. Include a forwarding thread, similar titles and another active conversation. Swap one parent or sender and require a mismatch.
- **VER-002** — Executable check. Follow updates with both threads open, switch focus while two requests are pending and approve one. Check request IDs, receiving turn and untouched peer. Inspect the view again after returning.
- **VER-003** — Executable check. In separate assignment and subagent cases stop the selected turn, verify the other continues and compare retained edits with disposable files. Reopen through Engine. Label unsupported, simulated and missing observations separately.

## Governing Values and Decisions — Axiology

Reduce the steps to follow delegated work without collapsing assignment, parentage and sender into one identity.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-002, OBJ-011 | REQ-001 | AC-001 | VER-001 | Relationship and sender comparison by message |
| OUT-001 | OBJ-002 | REQ-001 | AC-002 | VER-002 | Visible updates, approval target and unaffected requests |
| OUT-001 | OBJ-002, OBJ-011 | REQ-001 | AC-003 | VER-003 | Turn outcomes, prior edits and limits per relationship |
