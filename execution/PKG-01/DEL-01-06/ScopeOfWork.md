---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-01-06
package_id: PKG-01
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-038, SOW-039, SOW-040, SOW-103, SOW-117, SOW-121, SOW-131]
package_objective_refs: [OBJ-003, OBJ-010, OBJ-011, OBJ-012]
---

# DEL-01-06 · Trace one real workflow choice

## Purpose and Objective Traceability

Exercise the existing App entry, then the public Engine client using recorded data and a same-name variation. Tie observations to the examined head.

This is the first end-to-end path. It shows whether a person can inspect a method and send the intended choice through the desktop in PRD §4.

[PKG-01 · Engineering verification](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

The caller opens the real frontend and uses the workflow picker. Recorded Engine data grounds the client exchange. Label the synthetic namesake and any scripted state. DEL-03-04 checks delivery of the text and DEL-03-05 checks live use.

- **OUT-001** — Headless caller, recorded-data adapter and result capture.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Establish the usable entry and the selected project and workflow at the public transport boundary with one intentional send.
- **AC-001** — Loading the actual entry produces a usable first view. A removed startup call fails the check.
- **AC-002** — Before typing, both a featured supplied method and the project choice are available. Reading a chosen method shows its own instructions without a send.
- **AC-003** — A send carries exactly the chosen project and path. Changing only the chosen source changes that path. Any history claim stays within the available record. The evidence identifies the actual commit, input tree and fixture used for the entry and request observations.

## Production and Verification Method — Praxeology

Use a scratch home and authorized fixtures. Exercise initial entry separately from an already mounted component. Retain only safe evidence bound to the exact source and data revision.

- **VER-001** — Executable check. Load the scripted first-use scene through the web entry. Operate or inspect the enabled setup affordance, then repeat with the entry call omitted. A pre-mounted layout cannot satisfy this case.
- **VER-002** — Executable check. Inspect initial options, search for two identical names and read both by source. Compare distinct body markers and zero sent turns. Removing the featured list or swapping bodies must fail.
- **VER-003** — Executable check. Keep the preview fixed and alternate which namesake is selected. Reverse their order. Capture one addressed request per send, compare both arguments with the independent fixture and check the indicated workflow on return. Reject first-row substitution or invented history. Read the resulting evidence independently. Match its revision and inputs to Git HEAD, the clean tested tree and fixture bytes. Reject missing evidence, a stale or fixed revision across two commits, an altered fixture and a tree changed under the same HEAD.

## Governing Values and Decisions — Axiology

Minimize imitation of desktop behaviour. Preserve the distinction between a displayed label, a sent path and the instructions a supplier received.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-011, OBJ-012 | REQ-001 | AC-001 | VER-001 | Revision and first usable control |
| OUT-001 | OBJ-003, OBJ-012 | REQ-001 | AC-002 | VER-002 | Initial list, source, read body and send count |
| OUT-001 | OBJ-003, OBJ-010, OBJ-011, OBJ-012 | REQ-001 | AC-003 | VER-003 | Head, fixture, addressed messages and bounded history |
