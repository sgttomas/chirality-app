---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-02-02
package_id: PKG-02
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-008, SOW-046, SOW-119, SOW-121]
package_objective_refs: [OBJ-003, OBJ-011]
---

# DEL-02-02 · Verify what enters the bundle

## Purpose and Objective Traceability

Check which edition, harness resources, notices and licences belong in this build and how the existing stagers detect a wrong tree.

A project workflow and the supplied edition must remain distinguishable after installation. Resource checks protect the actual inputs to the Mac experience in PRD §§3–4.

[PKG-02 · Mac delivery and external dependencies](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

The selected release inputs include Library contents, supplier package where bundled, entry point, signatures, licences and fonts. Stage only authorized inputs in disposable roots. DEL-02-04 examines the assembled application.

- **OUT-001** — Resource fixtures, staging comparisons and recovery tests.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Check provenance, complete trees and resource destinations. Failed replacement must leave the prior verified edition usable.
- **AC-001** — The one selected Library stages intact, preserving relative paths, executable bits, licence, tools and workflows. An incomplete or altered tree fails before replacement.
- **AC-002** — The supplier matches the selected archive, Apple silicon target, layout, entry, team and version wherever bundled.
- **AC-003** — Both build identities map the intended resources and licences to their actual destinations. Unselected editions and incomplete trees fail.

## Production and Verification Method — Praxeology

Use scratch homes. Exercise stagers with local fixtures and independently authorized real inputs. Apply the existing owner approval rule to new binaries and archives. Repeat the affected comparisons if the selected packaging changes.

- **VER-001** — Executable check. Stage known good content, exercise a bundled tool and resolve each featured name. Introduce missing, extra, changed, linked and wrong-mode files separately and check rejection. Reopen and exercise the original after each failed replacement.
- **VER-002** — Comparison with a named reference. Where a supplier is bundled, compare the archive size and digest, installed file set and modes, executable identity, signing team, reported version and notices with the selected release and codex.json. Try a wrong target, altered executable and incomplete package. Keep any unexercised authentic resource check open. For Engine-managed installations, reject any supplier bundled in the App, compare each selected executable and version with Engine’s public installation state and exercise a missing executable separately from an empty installation.
- **VER-003** — Comparison with a named reference. Compare full source and destination sets for both effective build identities against the two selections, source notices and UI licence. Reject each missing or altered licence, a redirected resource, an extra edition, an unrelated study file and empty Library or supplier staging directories, including placeholder folders created by the build. Exercise each change alone and repeat on the restored inputs.

## Governing Values and Decisions — Axiology

Minimize repeated extraction while verifying every reused byte and required mode. Preserve a recoverable good edition when replacement fails.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-003, OBJ-011 | REQ-001 | AC-001 | VER-001 | Independent source inventory, rejection causes and usable prior tree |
| OUT-001 | OBJ-011 | REQ-001 | AC-002 | VER-002 | Selected package, platform, signing and version comparisons |
| OUT-001 | OBJ-003, OBJ-011 | REQ-001 | AC-003 | VER-003 | Destination maps and independent file checks |
