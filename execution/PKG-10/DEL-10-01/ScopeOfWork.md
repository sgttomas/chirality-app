---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-10-01
package_id: PKG-10
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-153, SOW-154, SOW-155, SOW-156, SOW-157]
package_objective_refs: [OBJ-015]
---

# DEL-10-01 · Return to the work

## Purpose and Objective Traceability

Keep a person’s project, conversation and working tools within reach while they
inspect Skills beside the chat (or on the full Skills page when no conversation
is open) or use the chosen server’s Workflows. PRD §4 separates returning to
work from deciding what runs.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — The IF-30 navigation and return paths—opening Skills in the right panel beside an active conversation, falling back to the full Skills page when no conversation is open, and keeping native Workflows reachable—with a comparison of native workflow behavior across interruption.

**Develop a workflow** opens the supplied Library `create-workflow` Skill
for reading from Workflows or the command palette. Return to the originating
conversation if its identity still matches the chosen environment. Otherwise
keep the named environment on the full Skills page. Adding the method to an
unsent message is a separate choice under IF-31.

From the definition editor, copy the selected passage or whole file, or offer it
to the originating conversation under IF-31. Identify the server, file, unsaved
edits or disk source, intervening disk changes and load errors. From the run,
carry the observed summary, step, question or result with its own server, workflow
version, run ID and status. Neither source establishes what code is running.

A Skill is readable material. A Workflow definition can be evaluated even on save.
T3 owns enablement, triggers, questions and execution. The receiver determines what
actually took effect.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Make each destination clear, preserve work across visits and leave every decision to execute with the person and the selected host.
- **AC-001** — Skills opens in T3’s right panel beside Files, Terminal and Diff when a conversation is open (via the sidebar button, the right-panel Add menu, the command palette and `/skills`), and opens the full Skills page when no conversation is open. A person with no ready agent can inspect Skills and prepare work. Opening either view or running `/skills` leaves Labs settings, definitions and runs untouched.
- **AC-002** — Opening Skills beside a conversation keeps the originating environment, project and conversation active with the unsent text, attachments and working selection intact. Leaving and returning from the full Skills page or Workflows restores the originating destination and reading position. Repeated entry does not create duplicate navigation or lose the reading position.
- **AC-003** — A named workflow environment survives a round trip through Skills. If it is unavailable or disabled, the person can identify it and choose a different one explicitly. A reachable primary cannot silently take over.
- **AC-004** — The selected server distinguishes a definition, a run, a waiting question and the result. Restart preserves the earlier step and its question. After a changed input, the original and fresh readings remain distinct. Repeating the same answer and start key in the fixture yields one run and one receipt.

## Production and Verification Method — Praxeology

Start in the upstream client fixture without a draft action. Repeat the route after
wiring it. The restart exercise has no account or external effect. Reliance on a
real repeated operation requires separate authorization and evidence from that
receiver.

- **VER-001** — Executable check. Start a fresh profile with no ready provider, then open a prepared project in the pinned client. Use the sidebar, right-panel Add menu, command palette and `/skills` with a conversation open, and the sidebar without one; close the narrow drawer and exercise keyboard navigation. With Labs off and on check native availability, requests and settings. Choose Develop a workflow from the palette and Workflows, including Definitions. Compare the selected source against the supplied entry with a local namesake open. On an unreachable thread verify that the palette opens the full reader and leaves the thread’s panel state untouched. Compare access to files, source control, terminals, previews and delegation with stock T3 Code 0.1.17.
- **VER-002** — Executable check. In a thread and a new draft give two destinations different text and attachments. Open Skills beside the chat, invoke `/skills` beside started text, and also visit the full Skills page, change a private copy, scroll, visit Workflows and return. Compare route IDs, draft contents, selected copy, position and history entries. Repeat with Develop a workflow, checking the draft before and after Add to message and the full-page fallback for a moved draft. Cancel the host’s unsaved definition prompt, then try again and move the draft while the prompt is open. Confirm and check the original environment, the full reader and the untouched draft. Inspect commands independently of displayed text. Quote a definition, run, step, waiting question and result. Check the source, destination and removable quote. Cancel and confirm leaving unsaved edits. Try Copy without a conversation and after a refusal. Check that no workflow operation or message submission follows.
- **VER-003** — Executable check. Check the visible server with one available and after a round trip with a named disabled or disconnected server and no eligible alternative. In the client fixture choose a second machine while the primary offers Workflows. Disable or disconnect the chosen one while in Skills. Return through the page links, reopened sidebar and palette with the other machine unavailable. Check the full ID, visible server and absence of another server’s run controls or invocation. Try colliding prefixes, then switch deliberately.
- **VER-004** — Executable check. Inspect the native views, then run the pinned T3 workflow service on disposable SQLite storage with a synthetic receiver. Stop at a question, change the input, restart and check the same run and earlier reading. Answer twice and repeat the start key. Compare fresh and earlier readings, open questions, run IDs and independently counted receipts.

## Governing Values and Decisions — Axiology

Keep navigation short without allowing convenience to choose another machine or
turn inspection into execution.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-015 | REQ-001 | AC-001 | VER-001 | Entry routes, available controls and absence of evaluation or launch |
| OUT-001 | OBJ-015 | REQ-001 | AC-002 | VER-002 | Before and after destinations, drafts and navigation trace |
| OUT-001 | OBJ-015 | REQ-001 | AC-003 | VER-003 | Requested and displayed machines, refusal and explicit switch |
| OUT-001 | OBJ-015 | REQ-001 | AC-004 | VER-004 | Service restart trace and receiver count for the exercised replay |
