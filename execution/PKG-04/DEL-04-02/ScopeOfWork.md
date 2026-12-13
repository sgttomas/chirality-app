---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-04-02
package_id: PKG-04
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-001, SOW-004, SOW-007, SOW-019, SOW-047, SOW-048, SOW-049, SOW-051, SOW-052, SOW-053, SOW-098, SOW-118]
package_objective_refs: [OBJ-002, OBJ-004, OBJ-009, OBJ-011]
---

# DEL-04-02 · Keep direct work usable

## Purpose and Objective Traceability

Make a reversible, memory-only comparison available beside the agent view in an opt-in study build. Let the person set it aside without saving.

This is the first direct App experiment in PRD §5. A person can bring unfinished material into a room already prepared for them and change their mind without arranging a project or agent first.

[PKG-04 · Direct work and control of changes](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

The study is explicitly selected in the frontend. Two manually supplied accounts and the relationship being tried stay in memory. The agent workspace remains a separate usable view. OQ-05 reserves the choice of a permanent surface.

- **OUT-001** — Development-only direct interaction, component and startup exercises.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Keep the direct interaction accessible independently of supplier startup. Use IF-14 to compare and keep alternatives, IF-15 for the adjacent view and IF-16 for build separation.
- **AC-001** — Each study instrument works on first launch without a harness, supplier sign-in, project setup or conversation. An unavailable, cancelled or failed agent start leaves edits usable.
- **AC-002** — A person can vary and recover a view, decline an interpretation, continue with the originals and leave without saving or training a preference. Gestures do not send turns.
- **AC-003** — The opt-in build contains the study. The ordinary frontend and production inputs omit the study entry, controls and package code entirely.

## Production and Verification Method — Praxeology

Follow DEL-03-01 in the shared workspace. Repeat the picker and native checks with both builds. Rehearse the first-use and failure paths separately from a practitioner’s open encounter. Do not add a native grant, filesystem operation or persistent scratchpad.

- **VER-001** — Executable check. Load the actual study entry with a fresh profile before the Engine UI starts. Enter and rearrange two accounts, invite an agent, cancel and edit again. Repeat with startup failure and with a missing supplier on the supported host. Fail a hidden first control or remount that loses edits. Read the current identity before any invitation. Require absence without starting the agent store.
- **VER-002** — Executable check. Change one relation, inspect and discard a variant, hide and reopen the agent view, then leave and relaunch. Compare originals, request count, App settings, storage and project files. Require no implicit dispatch, recording or standing choice. Recheck all three panels when invited.
- **VER-003** — Comparison with a named reference. Compare clean and warm production builds with the explicitly enabled build using actual module sets, lazy chunks, entry paths and resources. Inject an unreferenced-looking lazy import as a negative control. Re-run the existing UI and native paths. The release bundle has its own examination. On first use verify the live workspace dependency on MOD-05 is recorded in that PR.

## Governing Values and Decisions — Axiology

Shorten the path from an indication to a reversible experiment. Preserve a person’s freedom to abandon the result and continue elsewhere.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-004, OBJ-011 | REQ-001 | AC-001 | VER-001 | Entry conditions, usable controls and retained edits |
| OUT-001 | OBJ-002, OBJ-004, OBJ-009 | REQ-001 | AC-002 | VER-002 | Interaction sequence, preserved material and side-effect comparison |
| OUT-001 | OBJ-011 | REQ-001 | AC-003 | VER-003 | Build identities, resolved module differences and recovery results |
