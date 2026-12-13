---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-02-03
package_id: PKG-02
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-008, SOW-020, SOW-048, SOW-049, SOW-117, SOW-121]
package_objective_refs: [OBJ-001, OBJ-004, OBJ-011]
---

# DEL-02-03 · Observe native launch without a supplier

## Purpose and Objective Traceability

Establish what native bootstrap and shutdown can do when a supplier fails. Provide the readiness check for later workspace changes.

A person must be able to tell whether App can start at all when the agent is unavailable. This is the native precondition for PRD §5 direct use.

[PKG-02 · Mac delivery and external dependencies](../../_Decomposition/DECOMPOSITION.md#packages) · [Scope sources](../../_Decomposition/ScopeLedger.csv) · [Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md)

## Deliverable Definition — Ontology

Native readiness means a real macOS window and responsive webview under the tested app identity. Receipt of an Engine connection result alone cannot demonstrate that. The desktop view owns usable direct work.

- **OUT-001** — Native readiness witness, configuration checks and failure cases.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Independently observe startup, connection, continued native responsiveness and shutdown. Detect a missing native entry even if library unit tests succeed.
- **AC-001** — A working supplier and an unavailable one produce distinguishable connection results. The host reaches a usable window independently and closes cleanly in each case.
- **AC-002** — The initial observation allows an agent error. On the direct build the person can continue editing after setup fails or is cancelled.
- **AC-003** — The run uses the chosen identity, roots and only the host operations granted for this build.

## Production and Verification Method — Praxeology

Use an external witness or integration test outside native product source. Compare isolated available and missing supplier launches on Apple silicon under H2. Use scratch homes and separate app data. Keep routine mock checks distinct from native observations.

- **VER-001** — Executable check. Start the actual executable with distinct isolated configurations. Observe window creation, a responsive interaction, the connection result and termination including the child. An empty startup, blank unresponsive webview or leftover process must fail. Observe readiness independently of any expected agent error.
- **VER-002** — Executable check. Repeat native startup and shutdown after each workspace change. With a direct instrument available, change a value before cancellation or failure and again after it. Verify the first change survives and the second takes effect without a turn.
- **VER-003** — Comparison with a named reference. Compare the effective identity, resource roots, plugin set and grants with IF-07, IF-18, IF-19 and IF-22 using defaults and overrides. Verify data isolation across identities. Compare the entire registered command set with the pinned adapter and confirm no App tools or custom commands are offered. Executable check. On the isolated host exercise an allowed main-window operation and controlled refusals for an ungranted plugin action, an out-of-scope destination and a different window. Inspect the returned refusals and absence of effects. A configuration listing alone cannot pass.

## Governing Values and Decisions — Axiology

Prefer the smallest independent readiness signal. Never substitute process existence or a replay for a responsive window.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-001, OBJ-011 | REQ-001 | AC-001 | VER-001 | Tested build, processes, response and shutdown in both runs |
| OUT-001 | OBJ-004, OBJ-011 | REQ-001 | AC-002 | VER-002 | Native observations with the applicable view and edits |
| OUT-001 | OBJ-011 | REQ-001 | AC-003 | VER-003 | Identity, registrations, grants, addressed responses and observed effects |
