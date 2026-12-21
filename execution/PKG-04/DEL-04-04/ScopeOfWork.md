---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-04-04
package_id: PKG-04
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-005, SOW-006, SOW-054, SOW-093, SOW-094, SOW-095, SOW-096, SOW-097, SOW-098, SOW-099, SOW-100, SOW-101, SOW-102, SOW-104]
package_objective_refs: [OBJ-009, OBJ-010]
---

# DEL-04-04 · Examine the limits of a live request

## Purpose and Objective Traceability

Compare source, destination, caller, revision, timing and recovery for proposed operations against what the owner of each route could enforce.

A person asking about “these” may be pointing at unsaved rows in one of several views. Establish the limits of responsible action in PRD §5 before proposing any live connection.

[PKG-04 · Direct work and control of changes](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

The exercise contains two simulated routes to an operation. Source, caller, authority, destination, selection and observation time can each change. The owning program decides what takes effect.

- **OUT-001** — Two simulated routes, refusal cases and a decision brief for OQ-02 and OQ-03.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Separate inspection, highlighting, proposing and editing. State what each route could guarantee, where a separate copy is the limit and which effects cannot be established.
- **AC-001** — Only the indicated, authorized caller and chosen destination can initiate the simulated request. Attention alone leaves data unchanged.
- **AC-002** — An edit requires current permission and a matching basis at the instant of change. Without enforceable checks only a proposal or separate copy remains. Unknown results survive reconnection.
- **AC-003** — The comparison identifies unsupported live steps and the authority for each decision, including replacement of a shared interaction.

## Production and Verification Method — Praxeology

Use authorized synthetic records in two views. Reuse the deliberate copy path as a reference. Keep live operations and execution with the owners of OQ-02 and OQ-03. No new endpoint, runtime or shared replacement is authorized.

- **VER-001** — Executable check. On both routes vary caller, thread, filter, source closure and withdrawal one at a time. Require no turn for an unapproved or ambiguous request and exactly the approved target for the valid case. Compare transmitted material and owning state before and after highlighting.
- **VER-002** — Executable check. Compare a simulated owner that enforces permission and revision at the moment of edit with one that can only check beforehand. Give both the same initially valid request. Require an authorized direct edit only on the first route and a proposal or separate copy with zero original writes on the second. Change an input or withdraw permission between review and effect. Simulate lost acknowledgment before and after application and inspect each owner’s state. Distinguish refusal, application and uncertainty and reject blind retry on either route.
- **VER-003** — Judgment by the App owner with each affected program owner for shared behaviour and the operations each controls. Compare each proposed and existing route on the same cases, including narrower access, partial support and loss of connection. Identify what the simulation leaves open before considering replacement.

## Governing Values and Decisions — Axiology

Prefer the least access that serves the question. Never gain apparent continuity by hiding missing authority or an uncertain effect.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-009 | REQ-001 | AC-001 | VER-001 | Per-route request, reach and actual state |
| OUT-001 | OBJ-009 | REQ-001 | AC-002 | VER-002 | Enforcement available, offered action, original and copy effects, safe next action |
| OUT-001 | OBJ-009, OBJ-010 | REQ-001 | AC-003 | VER-003 | Guarantees by act, remaining evidence and unresolved owner decisions |
