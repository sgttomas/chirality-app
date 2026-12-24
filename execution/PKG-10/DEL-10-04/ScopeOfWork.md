---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-10-04
package_id: PKG-10
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-190, SOW-191]
package_objective_refs: [OBJ-018]
---

# DEL-10-04 · Read as one application

## Purpose and Objective Traceability

Let someone open the frontend, know it for Chirality and read in it for hours. Apply
PRD REQ-10 to T3’s own tools as well as to Skills and Workflows.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — The IF-35 appearance of the whole client: one set of colours and typefaces, a thread list, a conversation, a composer and side panels drawn with them, in light and in dark.

The look is called **Folio**. Paper and dark ink carry the work and copper marks what
concerns the person: the thread that is open, the words they wrote and a question that
waits for them. Sage marks what is done and slate what is running. IBM Plex Serif sets the
name, headings and answers, Plex Sans the controls and Plex Mono commands and code.

A person’s message is a line with a copper edge in place of a bubble. A theme that gives
messages a surface keeps it behind the line. An answer is set as text to be read, with its
actions below it. A question gives its choices as numbered
buttons. Details stand beside the conversation from top to bottom, and are T3’s card again while a
page floats over the conversation. A thread’s row gives its
title and state, then its project and what it is using.

T3 already names its colours and marks the parts of its pages. The look sets those names
and styles those marks, so a part T3 renames falls back to T3’s own appearance and still
works. A few things need T3’s source: the arrangement of a row until the person changes
it, the palette T3 measures and gives to pages an agent draws, the typefaces it falls back
to, the name of the default theme, the colours of the first paint and four marks T3 does not
set: initials it made up itself, a project’s name in a row nobody has arranged, the actions
on a message, and details with nothing floating over them.

T3 makes things quieter by letting the page show through them. Folio’s quiet ink is already
as light as reading allows, so an icon fades and words take that ink instead. A filled
button that is off is flat.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Give the client one readable appearance without taking away a control, a state or a choice the person has made.
- **AC-001** — Threads, a conversation, the composer, a waiting question, details, side panels, Settings, Skills and Workflows share the Folio colours and typefaces in light and in dark. The frontend shows them from its first paint.
- **AC-002** — A person’s messages, an agent’s answers and the record of its work can be told apart without colour. Whether a thread waits for the person, is running or is done is said in words.
- **AC-003** — A theme chosen in Settings replaces every Folio colour, in Skills and Workflows too. A chosen interface font replaces both the controls’ and the reading typeface, a code font replaces Plex Mono, and type grows with the chosen size. A thread row the person has arranged reads as it does in stock T3. Returning to the default restores Folio.
- **AC-004** — Every control T3 offers in these places can still be found by name, reached by keyboard and used. Icons hidden beside a word leave the word.
- **AC-005** — Text meets a contrast of 4.5 to 1 on each surface it stands on in both appearances.

## Production and Verification Method — Praxeology

Set T3’s named values before styling a page, and style a mark before patching a source.
Try the built client on a real T3 server with a replayed conversation. A page that compiles
can still fail when a thread opens.

- **VER-001** — Judgment by the owner, supported by photographs of the built client beside the drawings they chose. Photograph a waiting question, an opened record of work, the details, Skills, Workflows and Settings in both appearances.
- **VER-002** — Executable check. In the whole client, open a thread with messages from both sides. Read the state of a thread and the edge and width of a message from the page, in light and in dark.
- **VER-003** — Executable check. Choose a theme, a font and a row arrangement through T3’s own settings. Compare the colours, typeface and row with those chosen, then return each to its default.
- **VER-004** — Executable check. Run T3’s own checks of the thread list, the layout, the conversation and a waiting question with the look on the page, and those of the commands on the changed client. Compare the named controls of a message, an answer and a question with those of stock T3.
- **VER-005** — Executable check. Calculate the contrast of each text colour on each surface it uses, and of every visible word of an open thread as drawn, faded words included. Compare the values given to T3’s scripts with those on the page.

## Governing Values and Decisions — Axiology

Prefer reading to decoration. Take the smallest change to T3 that gives the look, so that it
can follow T3 to its next version. The owner chose this look from drawn alternatives.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-018 | REQ-001 | AC-001 | VER-001 | Photographs of the built client beside the chosen drawings |
| OUT-001 | OBJ-018 | REQ-001 | AC-002 | VER-002 | States and message styles read from the page |
| OUT-001 | OBJ-018 | REQ-001 | AC-003 | VER-003 | Colours, fonts and rows before, during and after a person’s choice |
| OUT-001 | OBJ-018 | REQ-001 | AC-004 | VER-004 | T3’s own check results and the controls found by name |
| OUT-001 | OBJ-018 | REQ-001 | AC-005 | VER-005 | Calculated contrast for each pair and matched values |
