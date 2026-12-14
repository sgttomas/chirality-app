---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-05-01
package_id: PKG-05
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-003, SOW-047, SOW-055, SOW-056, SOW-057, SOW-058, SOW-059, SOW-104]
package_objective_refs: [OBJ-004, OBJ-005, OBJ-006, OBJ-010]
---

# DEL-05-01 · Work on a relationship

## Purpose and Objective Traceability

Try an independently revisable correspondence across different accounts, and reuse it whole in a second setting. Include a network with an omitted link.

Two accounts can agree on a layout yet disagree about whether it will serve another outage. PRD §§2 and 5 make the relationship itself available for examination.

[PKG-05 · Composition and application kernels](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

A correspondence joins independently editable accounts for a purpose. Its conditions and exceptions can vary without changing the generators. A missing link in a network may conceal reliance.

- **OUT-001** — Editable example, independent rule and contradictory cases.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Demonstrate independent revision of a relationship and reuse of the whole in another setting. Distinguish a change in conditions, an earlier limit and insufficient evidence.
- **AC-001** — Someone can select, vary, condition and withdraw one correspondence while leaving both source accounts intact.
- **AC-002** — An obsolete agreement, an agreement limited to one outage and a missing record lead to different claims about the earlier choice even if the next recommendation agrees.
- **AC-003** — The relationship can be used as a part elsewhere and reopened when a premise changes.

## Production and Verification Method — Praxeology

Use ordinary files and the direct study comparison on permitted copies. Keep the example and network editable outside the shipped product. Identify any operation requiring a live program separately.

- **VER-001** — Executable check. Keep the generators and footprints fixed. Change only the sharing rule, reverse the change and try the same acts in the ordinary files and the direct study. Compare the source contents and the decision reached in each case.
- **VER-002** — Comparison with a named reference. Compare each conclusion with the dated operating terms or deliberate gap in the authorized example. Trace a missing network link to an actual use. Reject an invented agreement or a conclusion based only on the final drawing.
- **VER-003** — Judgment by a practitioner examining both settings. Move the combined example to another use, vary a premise and demonstrate a consequence. Identify what survives in ordinary files, what needs another instrument and what remains a human choice.

## Governing Values and Decisions — Axiology

Prefer fewer transformations between the source accounts and the question. Retain the difference that changes the action even when both pictures look alike.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-004, OBJ-005 | REQ-001 | AC-001 | VER-001 | Source comparisons, chosen rule and affected decision |
| OUT-001 | OBJ-005, OBJ-006 | REQ-001 | AC-002 | VER-002 | Supported historical claims and the omitted reliance |
| OUT-001 | OBJ-005, OBJ-010 | REQ-001 | AC-003 | VER-003 | Second use, changed premise and limits of each route |
