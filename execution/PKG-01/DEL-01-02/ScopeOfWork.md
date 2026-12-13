---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-01-02
package_id: PKG-01
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-124, SOW-126]
package_objective_refs: [OBJ-012]
---

# DEL-01-02 · Check changed source

## Purpose and Objective Traceability

Check production, tests and tooling for comment and suppression hygiene. Keep exceptions explicit and reviewable.

Repeated mistakes should become cheap to catch without turning ordinary explanations into a second instruction system. This supports independent examination of the software that delivers the desktop.

[PKG-01 · Engineering verification](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

Source includes Rust, TypeScript, TSX, JavaScript and scripts, including their tests and check code. A quoted example, required annotation and executable suppression have different effects.

- **OUT-001** — Changed-source checker and language fixtures.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Detect prohibited changes in actual code while allowing narrowly justified annotations, literal data and explicitly identified negative fixtures. Keep any suppression or exception visible to review.
- **AC-001** — Bare deferral and workaround markers, disabled code and work-history comments fail. Literal strings and ordinary explanations survive.
- **AC-002** — Bare lint and type suppressions fail. A reasoned suppression or an edit to the exclusion rule still requests review.
- **AC-003** — An exemption applies only to its named negative examples. A workflow step justification remains readable by the check that uses it.

## Production and Verification Method — Praxeology

Use native syntax and lints where available. Inspect changed lines or a whole clean file. Reserve comments for required annotations, extracted API documentation or brief explanations of a non-obvious constraint that the code cannot express.

- **VER-001** — Executable check. Exercise TODO, FIXME, HACK, XXX, WORKAROUND and DEPRECATED in comments, commented blocks, PR and work IDs and session narration in each applicable language. Pair with literals, valid documentation and necessary local reasons. Include multiline and edited comments. If an approved hold format exists, accept a valid reference and reject a lookalike without authority.
- **VER-002** — Executable check. Add an attribute or directive alone, with a rule name only, and with a specific reason. Verify refusal or referral as applicable and check that an ignored test cannot silently remove scrutiny. Include a Python unittest skip and an edit that removes the only test.
- **VER-003** — Executable check. Put identical material inside and outside the allowed fixture, then move the file and edit the exception. Require detection outside and a review signal for the exception edit. Retain valid step references.

## Governing Values and Decisions — Axiology

Prefer less private lint machinery and less commentary. Retain reasons a maintainer needs to avoid breaking a platform or protocol invariant.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-012 | REQ-001 | AC-001 | VER-001 | File, line, rule and paired control |
| OUT-001 | OBJ-012 | REQ-001 | AC-002 | VER-002 | Suppression cases and review signals |
| OUT-001 | OBJ-012 | REQ-001 | AC-003 | VER-003 | Matched path, exception and changed route |
