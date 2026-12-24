---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-10-02
package_id: PKG-10
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-158, SOW-159, SOW-160]
package_objective_refs: [OBJ-015]
---

# DEL-10-02 · Carry a reviewed message

## Purpose and Objective Traceability

Allow one reviewed message to enter the intended unsent composer without committing
the person to sending it. Apply PRD §§4–5 on the selected Skill, destination and
intervening work.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — A deliberate draft action under IF-31, supplied through IF-29, with the ordinary copy route still available.

An offer is distinct from a write. Insertion can persist or synchronize under T3’s
rules. Only a separate host action can submit the message. A visible draft
establishes neither delivery nor use.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Bind the offer to the originating composer, check eligibility again at the write and refuse uncertainty without overwriting work.
- **AC-001** — Before insertion the person can identify the machine, project, thread or new draft and exact proposed text, including when the Skills panel is maximised over the chat. Inspecting or cancelling leaves the draft unchanged. No offer is inferred from a saved link or change of focus.
- **AC-002** — A deliberate insertion adds the offer to an eligible empty or already started unsent native draft without disturbing existing words, attachments or settings, and shows that it is in the message. A skill (whichever companion file is open for viewing) is always added synchronously as a removable quote on its own line at the end of the message (regardless of caret position) through `addReviewComment` with a brief provenance note naming the choice, edition, edited state and companion locations (beside an installed skill of the same name and edition, or the pinned Library folder; or stating that a local file includes no companions), so the agent receives the text the person read. A prepared brief enters an empty draft as plain editable text and a started draft as a removable quote, labelled **Add brief to message**. While the item is in the message (whether added from the panel or the full Skills page), the button reads **Remove from message** and removes only the characters added (and every identical copy) without disturbing other words, attachments, quotes or settings; reading presence from the draft itself also follows hand deletion, sending and conversation switches. The person can review, edit or remove the item before deciding whether to send. No automatic submission, provider activation, command or retry follows.
- **AC-003** — Missing or changed targets (including a changed environment session), conflicting content, pending questions, queued edits, messages ending inside an unclosed code block and ambiguous input leave all drafts intact. Repeated clicks, double-clicks or crossing between the panel and full Skills page never insert a duplicate. Text exceeding T3’s quote limit (`32,000` characters) or expanded message limit (`120,000` characters including attachments and other context records) is refused plainly without silent truncation. Refusal keeps the separate copy route available. An interrupted or uncertain write must not be retried automatically.

## Production and Verification Method — Praxeology

Use the actual T3 composer with synthetic projects and no account. Exercise both
empty and started drafts carrying attachments and settings, clicking Skills beside
the chat. Check both live editor state and saved conflicts visible to this
client. A local comparison cannot establish exclusion of simultaneous writers on
other clients.

- **VER-001** — Executable check. Open Skills from the right panel (both beside the chat and maximised), from the full Skills page on each supported composer and separately from an unrelated page. Inspect the target and proposal before insertion. Cancel, switch conversations and use Back. Compare draft snapshots and stored values. A stale offer must neither reappear nor follow focus.
- **VER-002** — Executable check. Compare the actual desk preview with the proposal, the addressed native store, the visible editor and the dispatched command / projected agent message for empty and started drafts (with an attachment and non-default settings). Exercise adding and removing a quoted skill (including while viewing `execution.json`, verifying `SKILL.md` is added, its provenance note names both companion locations, and its body matches what the person read), toggling **Remove from message** (including exact character-for-character round-trips for interior caret, blank lines, trailing spaces, attachments before/after, trailing typed words, unrelated skill and workbook quotes, and duplicate copies), deleting the chip by hand, switching conversations, sending, deduplicating across panel and full Skills page, and adding a prepared brief into both empty (plain text, preserving later edits) and started (quote) drafts. Include whitespace and a private marker in unrelated work. Reopen, edit and inspect the other drafts and dispatch trace, distinguishing ordinary host visits from sending.
- **VER-003** — Executable check. Change the machine under the same draft ID, change the environment session while the panel or confirmation stays open (and confirm reactive redraw permits the next click), and reuse a thread ID on another machine. Disconnect or remove the target. Try a late edit, an attachment alone, a saved competing tab edit, a pending question, a queued edit, an unclosed code block (and closing it), command or mention syntax, double-click insertion, an edited local copy, an oversize quote above `32,000` characters, and a message that stays within `120,000` characters without its attachment but exceeds `120,000` once the attachment is projected. Check destination keys, attachments, metadata, refusal text, Copy availability and calls before and after refusal and subsequent navigation.

## Governing Values and Decisions — Axiology

Prefer fewer writable cases over any risk of choosing a substitute. Preserve the
person’s ability to take the text separately.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-015 | REQ-001 | AC-001 | VER-001 | Origin and preview identities, cancellation and expired offer |
| OUT-001 | OBJ-015 | REQ-001 | AC-002 | VER-002 | Exact text, retained settings, edited draft and host calls |
| OUT-001 | OBJ-015 | REQ-001 | AC-003 | VER-003 | Independent negative cases with unchanged drafts and no delayed action |
