---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-11-03
package_id: PKG-11
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-161, SOW-165, SOW-168]
package_objective_refs: [OBJ-016]
---

# DEL-11-03 · Prepare the build and test tools

## Purpose and Objective Traceability

The direct and hosted controls must be exercisable as each is built. Supply
the tools before either relies on the finished frontend. PRD §3 identifies
the host and REQ-08 calls for a way to try changes separately.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — The locked build tools, standalone renderer, disposable client preparation and installed-browser test configuration.

This part supplies the machinery for examining each input. DEL-11-01
uses it to qualify the combined outputs. A fixture can stand in for a
part that has yet to be built.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Make an isolated local exercise possible with fixed examples before the final components and release checks are present.
- **AC-001** — A minimal control builds into a self-contained HTML document with its applicable notices using the ordinary offline renderer. No T3 import or personal profile is required.
- **AC-002** — A disposable export of the identified client supports type, unit and browser checks on the selected inputs using the installed browser. The compiler has enough memory to examine the project and still rejects invalid types. No user session, installed frontend or separate Electron runtime is required.

## Production and Verification Method — Praxeology

Use a supplied Library export and the pinned T3 sources in separate
scratch locations. The compiler, browser configuration and commands
can be tried with minimal inputs. Repeat with the actual callers as
they become available.

- **VER-001** — Executable check. Render a small fixture in an isolated root without the real desk, host or packaging logic. Check it contains the known input, inline assets and the required notices.
- **VER-002** — Executable check. Typecheck a valid and an invalid fixture under a restricted process default. Verify native compiler memory reporting and the compiler rejection. Check memory use on the complete pinned web project. In a disposable pinned client, apply the browser configuration and run the upstream pane and inbox fixtures before inserting App code. Compare the source and installation locations before and after.

## Governing Values and Decisions — Axiology

Use the same tools early and at integration. A small example can show
that the tools work. The real caller and complete copy have their own
examinations.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-016 | REQ-001 | AC-001 | VER-001 | Independent fixture and rendered document |
| OUT-001 | OBJ-016 | REQ-001 | AC-002 | VER-002 | Isolated compiler controls and native client fixtures |
