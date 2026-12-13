---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-01-01
package_id: PKG-01
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-123, SOW-125, SOW-135]
package_objective_refs: [OBJ-012]
---

# DEL-01-01 · Account for the code

## Purpose and Objective Traceability

Check tracked ownership and dependency direction from the accepted structure and native build inputs, including unshipped paths and changes of root.

A change can remove the last measured source in a module while leaving every reported file green. The development environment must expose this before desktop work relies on its checks.

[PKG-01 · Engineering verification](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

A product location is a compiled or shipped root in [Product Structure](../../PRODUCT_STRUCTURE.md). Generated inputs, build machinery and dedicated tests need an explicit place outside those roots. Inline Rust tests follow the containing source.

- **OUT-001** — Ownership and edge checker with mixed-tree fixtures.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Account for the entire tracked tree and every live product unit. Reject undeclared or reversed dependencies without treating a response to a call as another dependency.
- **AC-001** — Every tracked path has exactly one disposition. Each live unit contributes actual product files. A target enters the count with its first implementation.
- **AC-002** — Every product dependency has a permitted direction or an explicit departure. A private dependency of an external provider creates no new App entry point.
- **AC-003** — Moves preserve ownership through a mixed tree and account for old and new test and build inputs.

## Production and Verification Method — Praxeology

Run on the checked-out revision and compare native build metadata with the live map. Use the TypeScript resolved file sets and Cargo workspace, package and dependency information. Check runtime and resource contracts separately. Refer a boundary that needs custom syntax parsing back to its steward.

- **VER-001** — Executable check. Compare the full Git file list with the classified sets in both directions. Introduce an unowned file, overlapping roots and an empty live unit separately. Each must identify its offending path or unit.
- **VER-002** — Comparison with a named reference. Compare resolved product imports separately from test and setup inputs, package sources, native targets and resource mappings with PRODUCT_STRUCTURE.md. Reject a reversed edge, a provider losing its own dependencies, an unchecked source and an external HTML entry. Exercise test, tool, build-config, development-only, replay and direct platform imports individually. Require detection of extra resources and missing licences even when compilation succeeds.
- **VER-003** — Executable check. Exercise old-only, split and new-only fixtures with compiler and cache inputs. Drop one live root while files still exist there, then restore it. Require a failure and a clean recovery. Repeat with the first real working-alternatives file.

## Governing Values and Decisions — Axiology

Prefer fewer rules derived from the build. Never reduce the measured population to make a move look complete.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-012 | REQ-001 | AC-001 | VER-001 | Counts per unit and named failures |
| OUT-001 | OBJ-012 | REQ-001 | AC-002 | VER-002 | Observed edge and governing rule |
| OUT-001 | OBJ-012 | REQ-001 | AC-003 | VER-003 | Tracked sets and verdict by layout |
