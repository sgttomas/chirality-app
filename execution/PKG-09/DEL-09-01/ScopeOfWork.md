---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-09-01
package_id: PKG-09
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-136, SOW-137, SOW-138, SOW-139, SOW-140]
package_objective_refs: [OBJ-013]
---

# DEL-09-01 · Build the supplied Skills

## Purpose and Objective Traceability

Give a person a readable method whose origin and limits survive copying
from Library into App. This supplies the selection in PRD §4, “Use and
develop a skill”, and the comparison in §2.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — The IF-26 collection of unchanged packages from the pinned Library edition.

A package contains its entry and companions. A shared tool reached by a link
remains an external prerequisite. Library publication and provider registration are
separate choices.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Read only from a verified edition. Preserve what the source instructs, what it depends on and who may use it.
- **AC-001** — The input matches the published Library edition pinned in methods/library.json, including paths, contents and executable bits. A missing, extra, replaced or linked input stops assembly before the collection is offered.
- **AC-002** — Each of the 32 supplied Skills retains its SKILL.md with its original edition, kind, name, path, instructions and attribution. Include the licence and indexed resources. Resolve links to the correct package or shared source. Retain execution conditions separately without granting tool access.
- **AC-003** — Engineer the environment is supplied from the pinned Library edition with its companion comparison guide and execution conditions, giving a practitioner a way to reconstruct an intervention, vary one condition and try a contrary example without revealing the expected answer.

## Production and Verification Method — Praxeology

Use a local release copy for the positive comparison. Keep the original available
when challenging the collection.

- **VER-001** — Comparison with a named reference. Compare the input tree to the released Library tree at the commit in methods/library.json. In disposable copies remove a condition, alter a companion, flip a mode, add an entry and substitute a link one at a time. Require refusal in each case.
- **VER-002** — Comparison with a named reference. Walk the release’s skills/index.json in both directions against the collection. Compare each package digest with skills/integrity.json and each entry, link target, companion, mode, role list, execution.json and licence with the release. Inspect local draft headers for added permissions.
- **VER-003** — Judgment by the method maintainer. Follow the supplied Engineer the environment Skill and its companion comparison guide using the forecast correction in PRD §2 and a second project without the same rule. Identify the unchanged request, the variable, the private expectation and who controls the actual change. Check the Library inventory remains intact.

## Governing Values and Decisions — Axiology

Keep the original package intact so a person can compare it directly with
its source. Keep attribution and restrictions with each variation.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-013 | REQ-001 | AC-001 | VER-001 | Release identity, tree comparison and rejection of each altered input |
| OUT-001 | OBJ-013 | REQ-001 | AC-002 | VER-002 | Source-to-output pairs, resource differences and authority comparison |
| OUT-001 | OBJ-013 | REQ-001 | AC-003 | VER-003 | Two trial outlines and the supplied Library entry with its companion guide |
