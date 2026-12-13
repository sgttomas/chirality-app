---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-03-01
package_id: PKG-03
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-019, SOW-020, SOW-021, SOW-022, SOW-023, SOW-024, SOW-049, SOW-117, SOW-118, SOW-121]
package_objective_refs: [OBJ-001, OBJ-002, OBJ-004, OBJ-011]
---

# DEL-03-01 · Enter agent work deliberately

## Purpose and Objective Traceability

Separate the agent view lifecycle from first use of App. Keep the three panels. Preserve supported setup and expose the current project and thread for a deliberate handoff. Apply B2 to unoffered controls.

A practitioner should be able to try the agent without making the rest of the workspace depend on its availability. Preserve the three panels and the entry choices in PRD §4.

[PKG-03 · Agent work and methods](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

IF-15 supplies the active project and thread or their absence. The agent view owns attention and the lifetime of the session, while IF-14 governs the destination of an offer. Hiding a view has no effect on authority.

- **OUT-001** — Agent view lifecycle and recorded startup tests.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Keep the public, typed Engine client and one store per session. Opening or dismissing the agent view must preserve adjacent work, supported setup and control of in-flight actions.
- **AC-001** — The person can initiate required installation where offered, start supplier sign-in, cancel, retry, renew from an open project and reach a first reply after adding a folder.
- **AC-002** — The three panels retain projects and threads, conversation and composer, workflows, changes and previews. A thread switch or missing destination exposes the new identity or absence accurately. Before opening the agent view a caller can observe absence without starting an agent store.
- **AC-003** — The adjacent control stays usable through unavailable setup, cancellation, dismissal and return. Hidden sessions do not duplicate, stop or send work.

## Production and Verification Method — Praxeology

Follow the T3 Code interaction pattern and the App design language. Inspect supported choices through recorded Engine states and labelled variants in a scratch home. Apply the MOD-06 sequence and repeat caller, native, production and study comparisons on every change.

- **VER-001** — Executable check. Drive successful, cancelled, failed and expired setup through the actual view using recorded and explicitly simulated states. Verify public requests, preserved project and visible response. Distinguish missing capability under B2 from tested client behaviour. Live handoff requires DEL-03-05.
- **VER-002** — Executable check. Open two projects with similar thread titles, change selection and remove one destination. Check identity events, visible controls and preview contents against the recorded model. Repeat DEL-01-06 and the native check. Compare both builds against IF-16. Verify the same PR moves IF-15 from target to the live table with its tracked definer, preserving the provider, invariant and change rule. Read IF-15 before opening the view. Require absence, no new store or connection request from that read and no change to a chosen destination.
- **VER-003** — Executable check. Edit an adjacent control. Hide and reopen the view during sign-in, a running turn, a pending question and a pending approval separately. Require the same store, pending state, request identity and edits. Check for zero implicit sends, answers, approvals, refusals, Stop or cancellation, including on unmount. Explicitly cancel, answer, decline and stop in separate controls and check the target of each. Inject a failed start and continue editing. Repeat with the direct instrument when present.

## Governing Values and Decisions — Axiology

Reduce how much a person has to set up to begin. Never turn a change of focus into cancellation, approval or a new destination.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-001, OBJ-011 | REQ-001 | AC-001 | VER-001 | State sequence, outbound calls and untested live cases |
| OUT-001 | OBJ-002, OBJ-011 | REQ-001 | AC-002 | VER-002 | Panel actions, exact identities and repeated checks |
| OUT-001 | OBJ-004, OBJ-002 | REQ-001 | AC-003 | VER-003 | Lifetimes, explicit actions, edits and absence of unintended calls |
