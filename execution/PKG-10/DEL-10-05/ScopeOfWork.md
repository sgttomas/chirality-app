---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-10-05
package_id: PKG-10
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-192, SOW-193]
package_objective_refs: [OBJ-019]
---

# DEL-10-05 · Point to a passage

## Purpose and Objective Traceability

Let an engineer ask about a passage in a PDF or Word document they already have,
using T3’s own viewers, while editing stays in the program that owns the document.
Apply PRD REQ-11 and the use of familiar applications in INT-01.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — The IF-36 additions to T3’s PDF and Word viewers: a floating selection toolbar with one action, **Add to message**, that carries the highlighted text, file or attachment name and every viewer page touched into the unsent composer quote mechanism.

T3 opens, lays out and draws PDF and Word documents. These additions read through
T3’s own viewers and never write to a document or send a message.

### What is included

- Project PDF and Word files opened in T3’s file preview panel (`PdfViewer.tsx` and
  `WordDocument.tsx`), named by project-relative path.
- Sent-message attachments opened in `FilePreviewPanel` and unsent-draft attachments
  opened in `ComposerFilePreviewDialog`, named by `attachment.name` with section
  title `Attached file`.
- Multi-page selections across virtualized (scrolled-off) pages, recording where a
  drag started when it begins and gathering unmounted pages from the engine (`pdf.js`
  `getTextContent()` or Word worker `text` RPC).

### What is left out

- **PDF quoting in an ordinary browser.** `BrowserDocumentFrame.tsx` is left untouched
  so browser users keep Chrome’s built-in PDF viewer. PDF quoting requires T3 Desktop,
  which always uses `PdfViewer.tsx`.
- **Presentations (`.pptx`), including speaker notes.** T3 0.1.17 draws slides on
  `<canvas>` with no selectable text layer (`Presentation.tsx` exposes DOM text only
  for speaker notes). Although `@betteroffice/pptx` 0.6.1 exposes `SlideDisplayList`
  (`TextBoxPrimitive` lines and runs), building a new text layer goes beyond adding
  to what T3 supplies, and specifications and reports arrive as PDF and Word.
- **Sandboxed documents (`.odt`, `.odp`, `.rtf`).** `DocumentPages.tsx` renders them
  in an opaque-origin `<iframe sandbox="">` that parent code cannot read without
  weakening the sandbox.
- **OCR, annotations written into documents and server changes.** A page with no text
  yields no selection and no action.

### Known limits

- **Two-column PDFs stored row by row.** `pdf.js` follows PDF content-stream order
  rather than clustering visual columns, so the highlight itself crosses columns row
  by row; the quote agrees with the highlight.
- **Right-to-left PDF text stored in logical order.** `pdf.js` assumes visual
  left-to-right glyph streams and reverses RTL runs, so logical-order Hebrew or Arabic
  in a PDF comes out reversed, matching T3’s own copy. It is left as a limit and not
  repaired here.
- **Soft hyphens and line-end hyphens.** Invisible soft hyphens (`U+00AD`) inside a
  word are dropped so words stay searchable (`temperature`). A hyphen drawn at the end
  of a line and the line break after it (`-\n`) are kept as highlighted.
- **Truncated long Word files.** Quoting is allowed on the pages T3 shows. Each quote
  names its page, and a selection cannot reach pages T3 did not show, so nothing is
  lost silently.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Let a person point unambiguously to a highlighted passage in a PDF or Word file in their unsent message, refusing plainly whenever any part cannot be carried, without altering the document or sending anything.
- **AC-001** — Selecting text in a PDF or Word page shows one action, **Add to message**, inside the viewer. Once text is selected the action can be reached, pressed and dismissed by keyboard. It works in a narrow panel and with right-to-left text. A page with no text shows no action.
- **AC-002** — The action adds one removable quote to the unsent message. It names the file, or the attachment as an attached file, and every page the selection touches as the viewer numbers them. It holds the words that are highlighted and no others, apart from invisible soft hyphens. What was already in the message is unchanged when the quote is added and when it is removed. Nothing is sent, and the document is not written.
- **AC-003** — A selection across pages holds the text of every page in it, pages T3 no longer has on screen included. When any part cannot be read, or the quote or the whole message would pass T3's limits, the person is told in plain words and nothing is added.
- **AC-004** — Reloading, switching or closing the file removes the action. A quote already added stays as it was and never takes text or a name from another file. T3's own checks of both viewers pass on the changed client.

## Production and Verification Method — Praxeology

Extend T3’s PDF and Word viewers using T3’s selection observer and positioning helpers
and reuse `AddToMessage.tsx` from `DEL-10-02`. Generate all test documents in code; the
repository holds no binary inputs.

- **VER-001** — Executable check. In the whole client, select text in a PDF and a Word document with pointer, double/triple click, select-all, backward drag, narrow panel and RTL Word text; reach, activate and dismiss **Add to message** by keyboard; confirm top-edge placement stays inside the scroll container and textless pages show no action.
- **VER-002** — Executable check. Start from a half-written message with an attachment; quote PDF (with line-end `-\n`, table and two-column row-by-row), Word (with `<w:softHyphen/>` and table), sent attachments and unsent draft attachments; check stored quotes, highlight agreement, provider payload (`file`, `range`, `section`, text), removal and absence of sent commands or writes.
- **VER-003** — Executable check. Drag across 6-page PDF and Word documents until the start page unmounts (forward and backward) and confirm every page’s text is carried; verify uncertain start, page text still loading, rejected engine reads, >32,000-character quotes, >120,000-character expanded messages and drafts ending inside an unclosed code block all refuse plainly and add nothing.
- **VER-004** — Executable check. Reload, switch, close and zoom while a toolbar is open; abort a mid-flight page read on reload/switch; open the same file in two threads; verify no stale toolbar, intact prior quotes and zero cross-file leakage. Run T3’s own `PdfViewer.browser.test.tsx`, `pdfLayout.test.ts` and `AttachmentFilePreview.office.browser.test.tsx` on the changed client.

## Governing Values and Decisions — Axiology

Prefer refusing plainly over adding a shortened or misanchored quote. Keep the patch to
T3 small enough to carry to its next version.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-019 | REQ-001 | AC-001 | VER-001 | Toolbar presence, keyboard reach/dismiss, narrow/top-edge bounds, RTL and textless pages |
| OUT-001 | OBJ-019 | REQ-001 | AC-002 | VER-002 | Quote metadata and text, retained draft and attachment, highlight agreement and provider payload |
| OUT-001 | OBJ-019 | REQ-001 | AC-003 | VER-003 | Unmounted multi-page gathering, plain refusals on uncertain ends, read errors and limits |
| OUT-001 | OBJ-019 | REQ-001 | AC-004 | VER-004 | Cleanup on reload/switch/close/zoom, two-thread isolation and T3 viewer test results |
