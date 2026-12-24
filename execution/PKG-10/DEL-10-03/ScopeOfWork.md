---
schema: chirality-deliverable-sow/v1
deliverable_id: DEL-10-03
package_id: PKG-10
decomposition_basis: execution/_Decomposition/DECOMPOSITION.md
project_scope_refs: [SOW-187, SOW-188, SOW-189]
package_objective_refs: [OBJ-017]
---

# DEL-10-03 · Point to cells and changes

## Purpose and Objective Traceability

Let an engineer ask about particular cells of a workbook they already have, and see
what changed in it, while editing stays in the program that owns it. Apply PRD REQ-09
and the use of familiar applications in INT-01.

[Objectives](../../_Decomposition/DECOMPOSITION.md#objectives) · [Product requirements](../../../docs/PRD.md) · [Interfaces](../../PRODUCT_STRUCTURE.md#interface-register)

## Deliverable Definition — Ontology

- **OUT-001** — The IF-34 additions to T3’s own workbook viewer: the contents of the selected cell, cells quoted in the message being written and a list of what changed between two versions.

T3 opens and draws the workbook. These additions read it and never write to it. The
viewer shows the results the file was saved with, so they agree with the program that
saved it, under manual calculation too. Results that an Excel data table fills in are
values to it, with no formula. When a formula has no saved result, as in a
workbook a script wrote, or the workbook asks to be calculated on opening, the viewer
calculates all of it.

An **entered** change is a difference in what a cell holds. A **recalculated** one is a
different result from the same formula, including one that an array formula fills in. A
formula is the same when its references differ only because the rows, columns or sheets
they name moved. If its result is the same too, it is listed apart as a **moved
reference**. So a formula that names other rows, columns or sheets by a new address is
always in the list, whichever kind it is given, and so is a name. A formula that only
follows its own row or column is left out, and so is a range written from its other end
or a whole column written by its rows. Fixing or freeing a reference with `$` is an
entered change.

The kind depends on an account of where every row and column went, worked out from the
two files. The account taken, of the sheets too, is the one found that would have cost
somebody the least work, and among equals the one with the fewest cells typed. A line
deleted or inserted counts one, as does a cell filled or changed. One change or one value
filled across cells counts three at most, in new lines and sheets too, and a reference
redirected alike in several sheets is one change. Formulas copied into a new line count one, and so
does a column whose cells were emptied. Changed words count three, since words name a
line, and so does a reference lost for no reason the account gives, since nobody types
one. It is not proof of what was done. A file can fit several: among equal lines, where
lines both came and went, where a formula was redirected to a neighbour of equal value,
or where blank ones went from the end of a sheet, which nothing in it shows. A formula
the account does not explain is listed as entered.

Where a deleted and an inserted line could equally be one line rewritten, it reads as
rewritten. A table sorted again reads as rows removed and added, or rewritten. Results
that an Excel data table fills in, and formulas that use a renamed name, read as
entered. Names Excel keeps for itself, such as a print area, are not compared.

The other version is another workbook in the same folder, a file the person chooses, as it
was when they chose it, or the previous save of the one on show. App keeps no history of
its own: the previous save is the one this window showed before the last, for as long as
the window lasts. Each goes by the save date its file holds, to the second, wherever the file keeps it. Where the file holds none, or
the same one in both saves, App gives none. T3’s server offers no earlier versions of a
workbook. A quote is a copy of what the viewer showed when it was added. It names the file, sheet and range, and carries no revision or proof of a current
calculation.

## Completion and Reliance Basis — Epistemology

- **REQ-001** — Make the particular cells and changes a person means unmistakable to them and to whoever receives the message, without altering the workbook or sending anything.
- **AC-001** — Selecting a cell shows its address and its value or formula. A merged cell carries the address its owning program gives it. Every result is the one the workbook was saved with, a blank one included, and stays so when a column or row is resized. A workbook with a result that was never saved, or that asks to be calculated, is calculated whole. Selecting and moving between sheets otherwise behave as in T3’s viewer.
- **AC-002** — Adding a selection puts its file, sheet, range, shown values and formulas in the current unsent message through T3’s own quoting. The text already written stays. Nothing is sent, and a later change to the workbook leaves the quote as it was. Cells quoted during a comparison carry nothing from the other workbook. A selection that cannot fit whole is refused, as is any cell of a workbook T3 shows only in part.
- **AC-003** — Comparing two versions lists every entered and recalculated difference with its place and both readings, and keeps the two kinds apart. A formula that gives the same result through a new address is listed as a moved reference, apart from both. Entries differ from their fifteenth digit and results from their fourteenth. A formula replaced by the number it gave is an entered change. An inserted or removed row or column is one change, and so is a run of blank ones between filled ones. Every change can be reached, however many there are. The heading and the quote name the other workbook and its save date. Names that were added, removed or pointed elsewhere are listed, hidden ones too, and those that follow moved cells are listed with the moved references. Identical content reports none. A version T3 can read only in part is refused by name, never compared.
- **AC-004** — When the file is saved elsewhere, returning to the window, in a thread or before one is sent, shows the new version, offers the previous save by its save date and repeats the comparison. Returning to an unchanged file disturbs nothing and records no version.

## Production and Verification Method — Praxeology

Extend the viewer T3 supplies. Compare whole workbooks away from the interface, so that a
large one does not hold it up. Write the test workbooks without the engine under test.

- **VER-001** — Executable check. In the whole client, open a workbook from the project, move by keyboard to an input and a formula past a merged row and compare the address and contents shown with what the file holds. Open workbooks whose inputs moved on after their results were saved, with text, blank, true or false, error, array and shared-formula results, and resize a column. Run T3’s own viewer checks on the changed viewer.
- **VER-002** — Executable check. Add a range and then a list of changes beside typed text. Compare the stored quotes with the cells, then change the file and compare them again. Inspect commands before sending, and the message a receiver gets after it.
- **VER-003** — Executable check. Compare versions that differ by one input, an input that moves no result, a formula typed over with its own number, a changed formula, one change filled down a column and in several sheets, an inserted and a removed row, an inserted column, a renamed sheet and formatting alone. Add sheet names that need quotes, ranges past the data, arrays, long blank stretches, equal rows, lists that only link to other lists, tables whose formulas build on one another or whose rows are alike, results pasted as values, one section replaced by another, a renamed sheet beside one like it, a copy of it or a new one in its place, results pasted into the last year before another is added, a row deleted above a blank one and another put in below, errors beside words that read like them, empty results of an array, ranges written backwards or over a whole sheet, references fixed with `$`, blank rows, hidden names, cells far apart, rows too large to read at once, more than 500 changes and identifiers of fifteen digits. State each expected difference from the edit made. Include results saved out of date and a workbook past T3’s limits. Then make random edits, insertions and removals in a separate model of how references move and require that every formula with a new address is listed. Where lines only came or only went, require exactly the edits made. Otherwise require an account that took no more work than what was done.
- **VER-004** — Executable check. Return to the window with the file unchanged, reopen it, then replace it and return again. Read the versions offered, their save dates and the comparison each time, with a file that holds no date and with two saves that hold the same one. Repeat on a real T3 server with files replaced on disk and with a workbook saved by its owning program.

## Governing Values and Decisions — Axiology

Prefer a complete, plain account of what changed over a shorter one, and never let a
recalculated result pass for something a person entered. Keep the additions to T3’s viewer
few enough to carry to its next version.

## Output and Evaluation Matrix

| Output | Objective refs | Requirement/claim refs | Acceptance refs | Verification refs | Evidence expectation |
| --- | --- | --- | --- | --- | --- |
| OUT-001 | OBJ-017 | REQ-001 | AC-001 | VER-001 | Addresses and contents against the file, and T3’s own viewer results |
| OUT-001 | OBJ-017 | REQ-001 | AC-002 | VER-002 | Quoted text against the cells, retained draft and the message received |
| OUT-001 | OBJ-017 | REQ-001 | AC-003 | VER-003 | Listed differences against each known edit, including those that must not appear |
| OUT-001 | OBJ-017 | REQ-001 | AC-004 | VER-004 | Versions offered and comparisons before and after a save, on simulated and real servers |
