---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-01-03
package_id: PKG-01
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-123, SOW-127, SOW-128, SOW-134, SOW-135]
package_objective_refs: [OBJ-012]
---

# DEL-01-03 · Select checks and scrutiny

## Purpose and Objective Traceability

Derive affected checks, review reasons and a one-line justification for each required step from the change and build inputs.

The maintainer needs to know why the proposed change exercises a check, including when a document or generated input is its only trigger.

[PKG-01 · Engineering verification](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

A route selects checks from both sides of a diff. A review reason identifies a consequential effect. A step justification names a criterion, invariant, boundary or fixed defect. DEL-01-07 owns hosted use.

- **OUT-001** — Local change router, step checker and route fixtures.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Keep the current minimum for every route. Unknown inputs require full checks and review. Independent examination applies to every PR.
- **AC-001** — Routing includes deletions, renames, mixed changes and non-code inputs read by checks. Safety still runs on documentation. An unknown input or missing comparison base requires the full route and an explicit reason for independent review.
- **AC-002** — Each required step has one meaningful, resolvable justification.
- **AC-003** — A reference actually covers the step’s effect.
- **AC-004** — The router identifies edits to checks or exceptions, structure or interfaces, scopes, consequential modules and standing authority separately.

## Production and Verification Method — Praxeology

Use changed paths, the live build graph and each check’s actual inputs. Reconcile the paired pin reader with DEL-02-01. Keep the current review rule when demonstrating hypothetical routing on fixtures.

- **VER-001** — Executable check. Compare a documentation-only change, a document consumed by a check, a moved manifest, a deletion and a mixed diff against an independent list of readers, including the release notices and desktop guide. With a valid base add an unrecognized input such as `apps/desktop/foo.toml` alone and then alongside a known document. Repeat with a new action outside the known paths. Separately omit the base. For each uncertainty require all full-route steps, including safety, typecheck and builds, and a review referral naming the uncertainty. Fail a docs-only fallback even if review is mandatory on every PR.
- **VER-002** — Executable check. Enumerate the actual required job steps independently, including unnamed actions. On a copy supply valid references, then delete each justification in turn and corrupt a target. Require the affected step to be named each time.
- **VER-003** — Judgment by an independent reviewer. Compare the command with its cited obligation. Substitute an unrelated but valid reference and reject the explanation.
- **VER-004** — Executable check. Exercise each of the five classes including a test skip, fixture change, suppression, pin, changed criterion and governance-only diff. Compare ordinary and consequential fixture roots. Verify all seven real roots and every PR retain review even without a special trigger. Include a file named only under Routed with and a factual scope edit. Require scope review for every section unless the router proves the factual part is isolated.

## Governing Values and Decisions — Axiology

Minimize repeated work where the same evidence serves. A shorter route must never omit a reader of changed input or hide a review obligation.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-012 | REQ-001 | AC-001 | VER-001 | Input and base, expected and selected commands, review referral and reason |
| OUT-001 | OBJ-012 | REQ-001 | AC-002 | VER-002 | Step inventory and broken references |
| OUT-001 | OBJ-012 | REQ-001 | AC-003 | VER-003 | Step, claim and counterexample |
| OUT-001 | OBJ-012 | REQ-001 | AC-004 | VER-004 | Trigger, reason, checks and review decision |
