---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-02-04
package_id: PKG-02
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-008, SOW-019, SOW-020, SOW-021, SOW-022, SOW-023, SOW-024, SOW-048, SOW-049, SOW-117, SOW-118, SOW-119, SOW-120, SOW-121, SOW-122]
package_objective_refs: [OBJ-001, OBJ-002, OBJ-004, OBJ-011]
---

# DEL-02-04 · Qualify the actual Mac build

## Purpose and Objective Traceability

Check the release candidate as assembled, including resource identity, visible controls, isolation of development state and supplier entry.

Qualification concerns what someone can actually install and operate on Apple silicon. It supplies the release comparison for PRD §4 and every shipped direct instrument under §5.

[PKG-02 · Mac delivery and external dependencies](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

The unit under examination is the specific assembled candidate. Inventory every offered harness, shipped control, release identity and resource using approved source inputs. The owner retains publication and sign-off.

- **OUT-001** — Release comparison and witnessed control exercises.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Tie the candidate, its tested revision and the witnessed behaviour together. An unavailable release input or required witness leaves the corresponding result open under H3 or B2.
- **AC-001** — Effective release name, version, identifier, target, resources, notices and runtime roots match the selected release. Development state and grants stay separate. The study is absent.
- **AC-002** — Each offered harness alone supports the packaged first-use journey and return. Identity and settings survive restart across harnesses on an approved capable build. Upgrading in place preserves access to App conversations from the Engine 0.5.0 adoption onward.
- **AC-003** — The installed three-panel controls direct the intended work.
- **AC-004** — Every shipped direct instrument permits fresh use without setup, cancellation and continued editing. An empty inventory establishes no direct capability.

## Production and Verification Method — Praxeology

Run the staged app build and bundle check on the actual candidate. Inspect the effective release overlay and installed result independently. Requalify affected paths on a changed pin, identity, bootstrap or build. Keep private material local.

- **VER-001** — Comparison with a named reference. Compare signed candidate metadata, installed tree and observed state roots with the release definition and DEL-02-01 and DEL-02-02 comparisons. Try development identity under the release name, swapped resources and a hidden study chunk. Verify all are detected, including assets loaded lazily. Include the working package, direct entry and the final handoff controls from DEL-04-03 when checking the production inventory.
- **VER-002** — Judgment by the owner operating the candidate. Repeat DEL-03-05 through real cancellation, retry, expiry, project addition and first reply. Repeat the in-place upgrade in DEL-03-05 VER-003. Record the starting and candidate versions, including any harness update. Compare per-thread associations with actual supplier history on return. Keep installation and cross-harness cases open when unavailable. Reject a result from another build or replay.
- **VER-003** — Judgment by the release integrator. Walk each shipped control against a list derived from PRD §4 and the candidate feature set, including workflow choice and revision, changes, previews, attachments, mentions, delegation, approvals and Stop where applicable. Compare addressed requests and file effects. Account for unavailable controls individually.
- **VER-004** — Judgment by the release integrator. Cross-check the inventory against shipped entries, then use each on a fresh profile with no harness or account. Try an edit, abandon setup and continue. Flag any study-only control or login dependency.

### Integrated examination

- OBJ-011 · Match the intended build and its staged bytes, check the supplier path and exercise the controls shipped on the supported Mac.

## Governing Values and Decisions — Axiology

Reduce repeated heavy work by qualifying an identified candidate once. Never transfer a pass across materially different binaries or supplier paths.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-011 | REQ-001 | AC-001 | VER-001 | Build and binary identity, resource and isolation differences |
| OUT-001 | OBJ-001, OBJ-002, OBJ-011 | REQ-001 | AC-002 | VER-002 | Private witness per offered harness and supported configuration |
| OUT-001 | OBJ-002, OBJ-011 | REQ-001 | AC-003 | VER-003 | Control inventory, applicable actions, gaps and independently observed effects |
| OUT-001 | OBJ-004, OBJ-011 | REQ-001 | AC-004 | VER-004 | Shipped inventory, edits and exclusions by candidate |
