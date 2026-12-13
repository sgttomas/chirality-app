---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-07-01
package_id: PKG-07
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-048, SOW-083, SOW-084, SOW-085, SOW-086, SOW-087, SOW-088, SOW-089, SOW-090, SOW-103]
package_objective_refs: [OBJ-004, OBJ-008, OBJ-010]
---

# DEL-07-01 · Develop a distinction by example

## Purpose and Objective Traceability

After experience with other instruments, try examples, reversals and a counterexample in an ordinary file without an agent.

Classification is a later inquiry into a distinction someone has begun to recognize in practice. PRD §5 allows examples where the person cannot state a rule.

[PKG-07 · Classification through experience](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

A case may be an ordered pair. An example refers to its permitted source. A finding records what was examined, with a distinction between rejection, uncertainty and lack of examination.

- **OUT-001** — Editable ordered cases, corrections and coverage comparisons.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Let a person group, correct, compare, discard or reuse examples without changing originals or initiating further work by default. Preserve the ability to start afresh.
- **AC-001** — The person can demonstrate a distinction, including order, without stating a rule or invoking an agent. Correcting one case leaves the other cases and distinction alone.
- **AC-002** — Two variants can disagree. A near miss, insufficient evidence, failed read and unknown coverage stay distinct. A person can inspect the supporting source or bypass both variants.
- **AC-003** — A kept or reused finding identifies the classifier version, source revisions and coverage where known. An unavailable earlier basis remains unknown.
- **AC-004** — Keeping and correcting start no training, monitoring, agent action or distribution. Training needs authority for that use.

## Production and Verification Method — Praxeology

Begin in an ordinary file without an agent. Use experience of a prior instrument and authorized or synthetic examples. Keep saved comparisons separate in ordinary project files. Identify any additional means needed to extend the search.

- **VER-001** — Judgment by a practitioner. Group pairs, reverse one and try a new pair. Change one judgment, then explicitly choose a counterexample to revise a separate version. Compare effects on other cases. Identify any assistance needed to extend the distinction.
- **VER-002** — Comparison with a named reference. Compare both results against permitted records with a missing calculation method, a permission dependency, a withheld reason and an unreadable item. Inspect cases neither selected. Reopen a source independently and try another grouping.
- **VER-003** — Executable check. Change one source and the distinction separately. Reopen the earlier result, remove a revision reference and inspect the remaining evidence. Pass a disputed finding to a workflow or another classifier, then discard it. Compare source bytes before and after.
- **VER-004** — Executable check. In the controlled example observe file effects and all available downstream calls after save, correction and chosen revision separately. Verify no implicit actions. Reject a training request without separate authority. State any unobservable supplier behaviour.

## Governing Values and Decisions — Axiology

Favor easy reconsideration and direct access to sources. More matches cannot compensate for concealed gaps or unauthorized training.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-004, OBJ-008 | REQ-001 | AC-001 | VER-001 | Ordered examples, local correction and deliberately revised variant |
| OUT-001 | OBJ-008, OBJ-010 | REQ-001 | AC-002 | VER-002 | Examined outcomes, missed cases and coverage gaps |
| OUT-001 | OBJ-008, OBJ-010 | REQ-001 | AC-003 | VER-003 | Source references, version differences, gaps and intact originals |
| OUT-001 | OBJ-008, OBJ-010 | REQ-001 | AC-004 | VER-004 | Observed writes and calls, permissions and observation limits |
