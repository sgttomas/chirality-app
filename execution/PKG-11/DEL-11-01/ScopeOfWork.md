---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-11-01
package_id: PKG-11
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-161, SOW-162, SOW-163, SOW-164, SOW-165, SOW-166]
package_objective_refs: [OBJ-016]
---

# DEL-11-01 · Build and recover the frontend

## Purpose and Objective Traceability

Give a person an inspectable custom frontend for T3 Code on Apple silicon Macs and
a direct instrument that works alone. PRD §§3–4 require a way to test a change
separately and recover the bundled interface.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — A single offline HTML file under IF-32 and a separate versioned frontend directory, inventory, verification command and recovery instructions under IF-33.

A disposable build can exercise the checks. Trust applies to a particular copy and
desktop pairing. The person controls selection. Restoring the interface cannot
reverse a disclosure or external effect.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Verify the sources before assembly, the complete copy before trust and the recovery path independently of the custom interface.
- **AC-001** — The build identifies the App revision, Library edition, T3 Code 0.1.17 release commit and locked dependencies. An unexpected revision, altered lock or incompatible patch stops assembly without changing a source checkout or an existing output.
- **AC-002** — The web entry reaches Skills, the draft action and native Workflows on the matching host. Both outputs use the same direct sources and catalogue. The independent HTML supports editing and reopening a case without the desktop bridge, a server or account. Each output carries its applicable licences and attribution.
- **AC-003** — A retained build uses a fresh directory. The verification CLI checks the selected installed .app version against the pinned release and verifies the complete copy and its protections against a separately retained inventory digest. A mismatch or missing reference prevents a positive result.
- **AC-004** — A person can inspect source, authority, who may replace trusted files and T3’s reporting and sharing controls. They can decline or select a custom frontend and restore the bundled interface through the host. An upstream update or incompatible build leaves a usable recovery route.
- **AC-005** — The active product, build and support instructions no longer depend on Engine, Tauri, earlier profiles or migration. Retirement preserves historical tags and leaves installed software and user data alone.

## Production and Verification Method — Praxeology

Supply small valid and damaged source, lock and output fixtures before assembling
the full product. Early desk and host checks use fixed inputs and the pinned client
directly. Repeat with the integrated sources before offering a build. An in-memory
restore cannot witness a desktop switch.

- **VER-001** — Comparison with a named reference. Resolve the release tags against methods/library.json and frontend/upstream.json, compare dependency locks and check the App revision before and after assembly. Substitute a wrong revision, lock and call site separately. Inspect the original trees and retry with a new destination.
- **VER-002** — Executable check. Trace the web bootstrap, lazy imports and workers from clean builds. Break a route while keeping its chunk and remove a referenced asset. Compare catalogues and notices with their inputs. Exercise a draft in the web client, then export a method and reopen a case in the isolated HTML with requests blocked.
- **VER-003** — Comparison with a named reference. Read the installed application’s version independently and compare it with the selected release. Invoke the CLI on the complete copy with the separately retained inventory SHA-256. Challenge a wrong host, missing digest, altered asset with a rewritten inventory, extra file, link and writable copy. Retry the unchanged original.
- **VER-004** — Executable check. Exercise the real T3 selection layer against assembled assets with in-memory settings and a recording window. Check decline, canonical directory, saved selection, reloads and clearing on restore. Judgment by the release integrator for desktop qualification. Compare an upstream update and mismatch, locate the controls and verify recovery independently of a working custom page on an authorized isolated Mac.
- **VER-005** — Comparison with a named reference. Reconcile the predecessor at the retirement basis in the product structure with current source roots, manifests, locks, entry instructions and release outputs. Inspect install and cleanup paths and compare historical tag targets. Exercise a clean build without predecessor inputs.

## Governing Values and Decisions — Axiology

Keep the offline dependency set small and rebuild in a fresh location. Never trade
independent verification or recovery for faster replacement.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-016 | REQ-001 | AC-001 | VER-001 | Pin and lock comparisons, source identity and refusals |
| OUT-001 | OBJ-016 | REQ-001 | AC-002 | VER-002 | Reachable assets, matched catalogues, notices and independent reuse |
| OUT-001 | OBJ-016 | REQ-001 | AC-003 | VER-003 | Installed version, independent digest, file inventory and rejection results |
| OUT-001 | OBJ-016 | REQ-001 | AC-004 | VER-004 | Selection service observations and separately witnessed host pairing, update and recovery |
| OUT-001 | OBJ-016 | REQ-001 | AC-005 | VER-005 | Removed dependencies, retained history and bounded cleanup |
