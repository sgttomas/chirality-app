---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-06-02
package_id: PKG-06
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-077, SOW-078, SOW-079, SOW-104]
package_objective_refs: [OBJ-006, OBJ-010]
---

# DEL-06-02 · Trace the basis and the return

## Purpose and Objective Traceability

Use project records, Library queries and available assignments to follow a finding to the governing revision and back.

Someone returning without the original conversation should be able to tell which terms governed a result and where a new requirement might matter. PRD §5 reserves dedicated project facilities under OQ-06.

[PKG-06 · Decisions across a project](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

The project’s own records govern. A query reports declarations at a particular revision. An inferred use and an absent record are separate observations. An assignment is distinct from integration.

- **OUT-001** — Small project fixture, query examples and a trace of decisions.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Exercise both directions of inquiry with ordinary project files, existing Library tools and available Engine records, keeping the governing revision and limits visible.
- **AC-001** — From the example output a reader can identify the relevant code, scope, need, purpose and known governing version. A later PRD cannot silently replace it.
- **AC-002** — From a changed purpose the reader can locate affected uses, an unrecorded dependency and unaffected work.
- **AC-003** — Where assigned, the work can be followed from assigner and brief through return to actual integration and any owner decision.

## Production and Verification Method — Praxeology

Provide two complete project revisions with a known declared input, an omitted reliance and a changed purpose. Use the same evidence in the direct and assisted routes. Keep the exercise separate from any second ledger or tracking service.

- **VER-001** — Comparison with a named reference. Compare the reconstructed chain with the original project tree and actual generating inputs. Offer a newer PRD separately, remove one source and contrast a failed query with a genuine no-match. Require the gap to remain visible.
- **VER-002** — Comparison with a named reference. Compare neighborhood, impact and touches results with independently inspected consumers on both revisions. Omit a known use from the declarations and require its recovery from the work with inferred standing.
- **VER-003** — Judgment by an independent project reader. Compare thread evidence with the integrated files and a proposal that did not land. Repeat using ordinary records and identical queries. Separate any step requiring unavailable history or a live connection.

## Governing Values and Decisions — Axiology

Reduce the effort to recover a decision without converting a possible dependence into an agreement or mistaking an incomplete record for independence.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-006, OBJ-010 | REQ-001 | AC-001 | VER-001 | Trace, revisions and unresolved source |
| OUT-001 | OBJ-006 | REQ-001 | AC-002 | VER-002 | Declared and inferred uses and checked unaffected case |
| OUT-001 | OBJ-006, OBJ-010 | REQ-001 | AC-003 | VER-003 | Attribution, standing of each result and limits by route |
