---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-01-04
package_id: PKG-01
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-123, SOW-129]
package_objective_refs: [OBJ-012]
---

# DEL-01-04 · Exercise changed product lines

## Purpose and Objective Traceability

Relate changed product lines to executed Rust and frontend sources, including previously untouched files.

For a change to the desktop, an unanswered question about what actually ran is more useful than a reassuring repository-wide percentage.

[PKG-01 · Engineering verification](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

The denominator is executable changed product source from the diff and live ownership map. Both Rust and frontend units count, including files never imported by the selected tests.

- **OUT-001** — Coverage comparison, path fixtures and local command.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Identify every uncovered changed executable product line and refuse a result whose inputs cannot support that conclusion.
- **AC-001** — For each language, covered and missed changed lines resolve to the correct source. An entire unimported file cannot disappear.
- **AC-002** — Missing, stale, ambiguous or partial evidence invalidates the measurement. Coverage informs review without vetoing integration. A legitimate empty product diff is distinguished from an empty report on a changed unit.
- **AC-003** — The provider works from the selected clean dependencies, including fresh and cached builds.

## Production and Verification Method — Praxeology

Match reports to the evaluated work and map generated locations to the original source. Compare the clean locked installation with the actual provider before reliance under B1. Preserve justified non-executable exclusions.

- **VER-001** — Executable check. Derive the changed lines from source independently for both added and modified files. Include a new unreferenced unit, non-executable lines and edits to previously unexecuted src/main.tsx and src-tauri/src/main.rs. Require both existing entries to be reported as uncovered on unit tests alone. Combine same-revision caller and native coverage with unit results. Credit only observed lines. Remove one report and require the miss to reappear.
- **VER-002** — Executable check. Swap revisions, omit a report, corrupt a path, remove a source map and drop a unit during a split. Contrast a true document-only change. Verify each reason independently.
- **VER-003** — Comparison with a named reference. Compare clean and warm runs on the same fixtures against the lockfiles, compiler inputs and known executed locations. Reject a report obtained only from an undeclared parent or separately installed provider.

## Governing Values and Decisions — Axiology

Minimize the cost per relevant change without removing untouched-by-tests files or substituting overall coverage.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-012 | REQ-001 | AC-001 | VER-001 | Per-language expected and reported locations |
| OUT-001 | OBJ-012 | REQ-001 | AC-002 | VER-002 | Revision, unit population and rejection causes |
| OUT-001 | OBJ-012 | REQ-001 | AC-003 | VER-003 | Provider identity, source mapping and repeat results |
