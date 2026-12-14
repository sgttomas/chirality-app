---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-03-02
package_id: PKG-03
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-019, SOW-025, SOW-026, SOW-027, SOW-028, SOW-029, SOW-030, SOW-031, SOW-032, SOW-033, SOW-117, SOW-118]
package_objective_refs: [OBJ-002, OBJ-011]
---

# DEL-03-02 · Direct and recover the intended turn

## Purpose and Objective Traceability

Exercise thread and harness choice, settings, attachments, mentions, forks, approvals, interruption and recovery through the existing App.

A person returning to a project needs to know both which conversation they addressed and what it changed. PRD §4 allows genuine gaps in supplier history.

[PKG-03 · Agent work and methods](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

A turn belongs to a specific project, thread and offered harness. A request has its own identity. History, visible changes and actual file effects are separate observations under the public Engine API.

- **OUT-001** — Recorded turn, file and relaunch comparisons.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Exercise the addressed controls on the integrated workspace. Preserve supplier settings, authority and available history through interruption, return and upgrades from the App adoption of Engine 0.5.0.
- **AC-001** — A new or resumed thread uses the intended project and offered harness. Available model, reasoning and access settings, attachments, mentions and forks reach the correct turn. After an upgrade, conversations in the same App and supplier profiles reopen with the earlier exchanges the supplier retains. Follow-ups continue the intended conversation, including after a skipped version.
- **AC-002** — An answer, refusal or Stop reaches only the intended request or turn, including when focus moves.
- **AC-003** — Completed edits survive Stop. The visible changes, previews and return after a history gap convey only what each source establishes.

## Production and Verification Method — Praxeology

Use recorded Engine turns with labelled variations and disposable files. Repeat after the final planned view change and any relevant integration change. Combine with delegated work from DEL-03-03. Keep real supplier outcomes with DEL-03-05.

- **VER-001** — Executable check. Select different projects and settings, send a distinguishable attachment and mention, fork and return. Inspect actual client payloads, fork basis and restored state independently of labels. Include unsupported controls. Keep choice and settings across harnesses open under B2 until exercised on a capable build.

  Before adopting an Engine pin, run the [conversation comparison](../../../tools/README.md#conversation-upgrades)
  from the Engine 0.5.0 adoption and the previous App revision. Seed two distinct
  conversations per harness and choose non-default Codex model and reasoning
  settings. Compare project, thread, harness, available settings
  and both messages before sending again. Check that each receiver gets its
  own earlier exchange with the new question, then reopen both turns. A fresh
  App profile must neither list nor open those conversations. Keep installed
  App upgrades with DEL-03-05.
- **VER-002** — Executable check. Present two pending requests, switch focus, answer a question and decline an edit. Interrupt a third turn after an edit. Compare request and target IDs with the pending set and verify unrelated work continues. Include the assignment and subagent cases.
- **VER-003** — Comparison with a named reference. Compare a permitted edit, declined edit and partially completed interrupted operation with independent file snapshots, diffs, previews and the provider history exposed by Engine after restart. Withhold one event. Fail any assertion that an omitted effect was reversed or never occurred.

## Governing Values and Decisions — Axiology

Minimize reconstruction on return without converting gaps into fabricated history or assuming Stop is rollback.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-002, OBJ-011 | REQ-001 | AC-001 | VER-001 | Addressed requests, choices and associations after relaunch and upgrade, with the earlier exchange at each receiver |
| OUT-001 | OBJ-002 | REQ-001 | AC-002 | VER-002 | Request, response, stopped work and continuing work |
| OUT-001 | OBJ-002, OBJ-011 | REQ-001 | AC-003 | VER-003 | File comparisons, returned history and unresolved effects |
