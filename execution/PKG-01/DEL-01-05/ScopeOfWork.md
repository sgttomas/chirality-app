---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-01-05
package_id: PKG-01
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-124, SOW-130]
package_objective_refs: [OBJ-012]
---

# DEL-01-05 · Challenge the tests

## Purpose and Objective Traceability

Change a relevant expression on a disposable copy and check that the selected tests notice. Measure cost separately for Rust and frontend changes.

An executed line can have no effective assertion. Show which faults the tests actually detect before relying on the proposed verification environment.

[PKG-01 · Engineering verification](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

A caught change needs an otherwise passing baseline and a failing relevant test on a valid variant. Build failures, missing tools, skips, timeouts and surviving variants are distinct outcomes.

- **OUT-001** — Focused mutation command, fixtures and timing comparison.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Evaluate changed Rust and frontend behaviour on disposable copies and retain the reason for every result. Do not change expected answers to improve the result.
- **AC-001** — A known fault in each language changes verdict when its decisive assertion is removed and restored. Untested changes are exposed.
- **AC-002** — An invalid or absent comparison never counts as a caught change.
- **AC-003** — Cost and placement are examined on comparable work.

## Production and Verification Method — Praxeology

Use the same selected source and tests for the control and variant. Restore the original between trials. Use local trials for a named risk. Routine mutation is outside PR, main and nightly verification.

- **VER-001** — Executable check. Start with working Library selection and layout cases. Mutate each, disable only its detecting assertion, then restore it. Include empty native startup and missing featured names. Show the actual survivors and repeat after their checks exist.
- **VER-002** — Executable check. Force a compile error, timeout, unsupported expression, no selected tests and a bad baseline separately. Check each disposition, verify the diff and compare original files after the run.
- **VER-003** — Comparison with a named reference. Compare elapsed times and the tested revisions of focused runs in both languages with the approved hosted budget and schedule. Any proposed required run needs separate owner approval and evidence of gaps cheaper checks miss.

## Governing Values and Decisions — Axiology

Prefer a small discriminating mutation over a large undirected set. Preserve visibility of unsupported or surviving changes.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-012 | REQ-001 | AC-001 | VER-001 | Baseline, variant, detecting test and restored verdict |
| OUT-001 | OBJ-012 | REQ-001 | AC-002 | VER-002 | Case counts, reasons and intact originals |
| OUT-001 | OBJ-012 | REQ-001 | AC-003 | VER-003 | Measured workload, timing and dispatch decision |
