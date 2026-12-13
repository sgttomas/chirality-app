---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-04-01
package_id: PKG-04
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-005, SOW-006, SOW-048, SOW-051, SOW-052, SOW-054, SOW-055, SOW-056, SOW-093, SOW-094, SOW-095, SOW-096, SOW-098, SOW-099, SOW-100, SOW-101]
package_objective_refs: [OBJ-004, OBJ-005, OBJ-009]
---

# DEL-04-01 · Try a change on a separate copy

## Purpose and Objective Traceability

Let a caller vary an identified part or relationship, reject a proposal or retain a separate result while keeping intervening work.

A practitioner needs to try a possible relationship without a later selection quietly choosing what a delayed reply affects. PRD §§3 and 5 place that decision with App.

[PKG-04 · Direct work and control of changes](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

MOD-05 supplies IF-14. A subject can be an item or an ordered relationship. Its indicated basis, a proposed variation and the work now in hand have independent identities. Callers pass observations about focus as plain values. A workspace caller can obtain them from IF-15. The package has no dependency on the view.

- **OUT-001** — Dependency-free local package, typed comparison operations and two caller tests.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Keep one typed decision about the subject, permitted use and result in a private in-memory package with no runtime dependencies or direct I/O. A person can inspect and decline before anything takes effect.
- **AC-001** — A person can vary, condition or withdraw only the relationship, reject a proposal or keep a separate result. Neither the earlier basis nor intervening work is overwritten.
- **AC-002** — An indication, an inference, permission and a choice to follow later selections remain distinct. A changed or ambiguous basis, subject or destination requires a fresh choice.
- **AC-003** — Live access cannot be inferred from a copy. Current authority and state are rechecked before a delayed effect. Unsupported effects stay proposals or separate copies. A one-off decision sets no default.
- **AC-004** — The package builds and is measured in isolation. Desktop tests alone cannot certify the boundary. The ordinary build excludes study code.

## Production and Verification Method — Praxeology

Exercise independent callers for a single item and an ordered pair. Use the real compiler and package inputs. On introduction publish the live root and interface path together and repeat ownership, hygiene, routing, coverage, mutation, regression and production-exclusion checks.

- **VER-001** — Executable check. Start with two different originals. Reverse their order, vary a relationship, edit one original, inspect and decline. Separately keep a copy, change it and compare the original and the current edit independently. Include an item with no conversation.
- **VER-002** — Executable check. With both callers hold the same subject, basis, permission and destination fixed and change only its origin from indicated to inferred. Require distinct provenance in the offer. Neither origin grants access. Repeat the same selection change with and without an explicit choice to follow. Require the followed case to identify the later selection as a new candidate and the fixed case to retain the original selection. Neither may redirect an outstanding proposal. Require a fresh choice before using a changed or ambiguous target. Separately vary subject, source revision, filter, same ID in another view, lookalike, project, thread, source availability and authority. Require a pause or a limited copy on mismatch. Confirm the unchanged case works for the selected purpose only.
- **VER-003** — Executable check. Withdraw permission between offer and decision, alter a contributing value, then simulate known application, refusal and lost acknowledgment. Check the exact effect state, absence of external writes or automatic retry and unchanged subsequent defaults.
- **VER-004** — Executable check. Compile outside the parent dependency tree without DOM or Node globals. Inject a UI import, parent-only React import, direct I/O and a type error separately. Require detection. Confirm the real typecheck route includes this unit and all named activation checks exercise it, then inspect ordinary and lazy output. Verify the same PR moves MOD-05 and IF-14 to the live tables with their tracked root and definer. Check dependency order and retain the agreed invariant and change rule.

## Governing Values and Decisions — Axiology

Prefer one small decision both callers can use without reconstructing it. Never trade away current work, consent or uncertainty for automatic reuse.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-004, OBJ-005 | REQ-001 | AC-001 | VER-001 | Input snapshots, edits and distinct results through both callers |
| OUT-001 | OBJ-009 | REQ-001 | AC-002 | VER-002 | Paired origins, selection-following choice, original and later subjects, destination and decision |
| OUT-001 | OBJ-004, OBJ-009 | REQ-001 | AC-003 | VER-003 | Decision, permitted reach and retry behaviour |
| OUT-001 | OBJ-005, OBJ-009 | REQ-001 | AC-004 | VER-004 | Compiler inputs, rejected cases, measured paths and output inventory |
