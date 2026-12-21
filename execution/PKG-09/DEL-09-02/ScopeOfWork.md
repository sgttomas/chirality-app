---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-09-02
package_id: PKG-09
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-141, SOW-142, SOW-143, SOW-144, SOW-145, SOW-146]
package_objective_refs: [OBJ-013, OBJ-014]
---

# DEL-09-02 · Keep a method of my own

## Purpose and Objective Traceability

Let a person keep a usable variation and recover the method they started from. PRD
§4, “Use and develop a skill”, and §5, “Discover through making”, require this work
to be possible without an agent.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — A direct reader and editor with a choice of single-file or complete package export under IF-27.

A file the person opens is a separate source even when its name or contents match a
supplied entry. A saved file says nothing about discovery by other clients.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Keep the chosen source, its editable copy and any earlier work independently available through selection, revision and export.
- **AC-001** — A person can find a method by name or purpose, inspect its instructions and companions and tell which copy they selected among namesakes.
- **AC-002** — Editing, declining or recovering a variation leaves the supplied entry and other drafts intact. An invalid or missing selection cannot substitute another copy.
- **AC-003** — A saved edit reopens as the chosen text in a fresh session. Package export retains attribution, licence, conditions and companions with their modes. A single file makes no package claim. Saving neither registers a method nor evaluates code.
- **AC-004** — A person can begin, inspect, change and keep a method in a clean browser without a host bridge, provider, account or conversation.

## Production and Verification Method — Praxeology

Start with a small fixture including a namesake and a missing resource. Repeat
against the complete collection. The assembled offline file is checked under
DEL-11-01.

- **VER-001** — Executable check. Open supplied, project and user examples with the same name, including a byte-identical loose file. Reverse their order and search by purpose and name, then inspect the selected text, origin and available resources. A loose file must not acquire the supplied package or eligibility.
- **VER-002** — Executable check. Make distinct edits to two methods, change focus, decline one edit and recover its original. Compare the other draft and both sources byte for byte. Try an invalid name, a missing selection and an unreadable replacement.
- **VER-003** — Comparison with a named reference. Inspect actual downloads outside discovery and loader roots. Compare the reopened entry with the reviewed edit and the unpacked resource set and modes with IF-26. Try an incomplete package. Use two client fixtures sharing one discovery root. Check that neither gains a registration. Check outputs and calls for installation or execution.
- **VER-004** — Executable check. Mount the direct entry with a fixed collection, no host action and network access blocked. Find a method, abandon an edit, then save and reopen a different edit. Check for setup dependencies and outbound requests.

## Governing Values and Decisions — Axiology

Reduce the steps needed to try a variation without losing the original or implying
access to absent resources.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-013 | REQ-001 | AC-001 | VER-001 | Selection identities, displayed bodies and resource sets |
| OUT-001 | OBJ-013 | REQ-001 | AC-002 | VER-002 | Before and after copies and refusals |
| OUT-001 | OBJ-013, OBJ-014 | REQ-001 | AC-003 | VER-003 | Reopened edit, package comparison and observed effects |
| OUT-001 | OBJ-014 | REQ-001 | AC-004 | VER-004 | Fresh start, recovered work and request trace |
