---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-02-01
package_id: PKG-02
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-117, SOW-120, SOW-124]
package_objective_refs: [OBJ-011, OBJ-012]
---

# DEL-02-01 · Identify the paired Engine consumers

## Purpose and Objective Traceability

Replace duplicate pin parsing with one reading of the HTTPS revision across both manifests and locks. Independently compare installed UI content and the adapter contract.

The desktop and its native adapter need to agree on what a request means. Equal version strings alone cannot establish that the installed code or bindings match.

[PKG-02 · Mac delivery and external dependencies](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

An Engine pin includes repository, transport, full revision and selected package. Compare the UI package, adapter and locked Engine crate family. A repacked archive and a checked-out tree are distinct evidence.

- **OUT-001** — Shared pin reader, independent sample checks and dependency comparison.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Use one dependency-free revision rule before npm installation and from the desktop test. Independently verify the implementation and public command boundary used for PRD §4.
- **AC-001** — Both callers require the selected repository, HTTPS, UI subpath and the same full revision in both manifests and every applicable lock entry. Missing, ambiguous or conflicting entries fail.
- **AC-002** — Installed UI files and native dependencies match the selected Git contents. Archive discrepancies stay explicit until explained under B1.
- **AC-003** — The native and UI public command families agree at that revision.

## Production and Verification Method — Praxeology

Compare both original callers and the replacement on identical files before removing either parser. Inspect every change of verdict against the HTTPS and single-revision rule. Keep the reader typed at the TS boundary.

- **VER-001** — Executable check. Before removing either original reader run both and the replacement on identical inputs. Compare each verdict against the independent source rule and justify every changed result. Vary each source separately. Try bare revision, alternate scheme, wrong subpath, root or resolved drift, mismatched Cargo query and fragment, omitted crate and conflicting second declarations in both orders and later tables. Include valid field reordering, comments and spacing. Require correct reasons on both callers, including before install for the safety scan and under strict desktop typing. Derive the package population from sources independently of crate names. Add a fourth Engine crate in the lock and in build and development dependencies. Test another revision and a non-HTTPS source separately. Require detection even with the original crates intact.
- **VER-002** — Comparison with a named reference. Enumerate the UI tree from the pinned Git object and compare file sets and bytes both ways. Resolve locked native packages against that same commit. Independently regenerate the package digest with recorded tools, compare it with the lock and retain any divergence even if every file agrees.
- **VER-003** — Comparison with a named reference. Compare the adapter registrations with Engine’s API definitions, generated bindings and UI command list under IF-08 through IF-10. Vary a command and a request type independently while the revision stays fixed. Any missing, extra or incompatible operation must surface.

## Governing Values and Decisions — Axiology

Eliminate repeated pin logic without letting both callers share the same undetected error.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-011, OBJ-012 | REQ-001 | AC-001 | VER-001 | Input variants, expected results, both callers and explained differences |
| OUT-001 | OBJ-011 | REQ-001 | AC-002 | VER-002 | Git tree, resolved sources, packaging inputs and separate digest finding |
| OUT-001 | OBJ-011, OBJ-012 | REQ-001 | AC-003 | VER-003 | Paired command and type differences at the chosen pin |
