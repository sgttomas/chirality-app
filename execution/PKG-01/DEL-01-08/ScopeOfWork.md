---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-01-08
package_id: PKG-01
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-123, SOW-124, SOW-125, SOW-126, SOW-127, SOW-128, SOW-129, SOW-130, SOW-131, SOW-132, SOW-133, SOW-134]
package_objective_refs: [OBJ-012]
---

# DEL-01-08 · Check the verification system itself

## Purpose and Objective Traceability

Exercise the integrated gate and review referrals with permanent controls, including faults that leave an ordinary test run green.

The integrated checks must expose a plausible wrong implementation for the reason claimed. This carries the examination of the development environment before dependent implementation.

[PKG-01 · Engineering verification](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

A regression consists of a clean change, a targeted fault and a repeat with only the intended control disabled in isolation. Use the actual routing and check configuration. A test of a rewritten stand-in cannot establish this result.

- **OUT-001** — Gate regression cases and runner over the real configuration.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Exercise each active control and review trigger independently. Preserve evidence of a missed fault even when another check would have blocked the same PR.
- **AC-001** — Boundary, changed coverage, user path, binding, safety and hygiene faults are detected by their intended check. Ineffective tests surface in the mutation route or designated independent examination.
- **AC-002** — All five review triggers operate even when a second trigger would refer the same change.
- **AC-003** — The complete check can itself fail and is exercised wherever the approved policy requires it.
- **AC-004** — Verification retains human examination of intent and scope.

## Production and Verification Method — Praxeology

Run against disposable changes with fixed inputs and one varied condition. Check the reconciliation exercise from DEL-01-09. Under H1 verify the approved wiring on changes to controls and in the full main suite.

- **VER-001** — Executable check. Try a reversed dependency, untested line, wrong method, mismatched command, harmless forbidden fixture, broken comment rule, missing step justification and an assertion that ignores its result. Require the named signal on each changed case, none on the clean case, and loss of that signal when its control alone is disabled.
- **VER-002** — Executable check. Vary a test, fixture, expected result, skip, suppression, config, interface, dependency exception, scope criterion, consequential location and authority text separately. Assert specific reasons with and without each trigger. Compare ordinary fixture roots and the seven real roots. Ensure review stays mandatory. Change only a routed companion and then only a factual scope paragraph. Require the interface referral and full scope referral respectively unless the factual section is mechanically isolated.
- **VER-003** — Comparison with a named reference. Compare selected jobs and revisions with the real route inputs and full-suite obligations. Remove one expected check, a negative fixture and a reader registration separately. Require a visible gap. Reproduce a failed-main hold and repair on local fixtures.
- **VER-004** — Judgment by an independent reviewer with the App integrator. Examine the correction in DEL-01-09 and a wrong implementation that still meets a proxy measure. Identify who can decide the unresolved question. No result changes required checks or review authority.

### Integrated examination

- OBJ-012 · Demonstrate clean and deliberately incorrect changes on the integrated checks and verify the reconciliation exercise in DEL-01-09 before opening dependent work.

## Governing Values and Decisions — Axiology

Prefer a small case that isolates one lost guarantee. Preserve real routing, including reliance on non-code inputs and independent review.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-012 | REQ-001 | AC-001 | VER-001 | Case, exact configuration, decisive signal and disabled comparison |
| OUT-001 | OBJ-012 | REQ-001 | AC-002 | VER-002 | Per-trigger positive, negative and overlap results |
| OUT-001 | OBJ-012 | REQ-001 | AC-003 | VER-003 | Missing controls and execution routes |
| OUT-001 | OBJ-012 | REQ-001 | AC-004 | VER-004 | Affected criterion, competing case and decision owner |
