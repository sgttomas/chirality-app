# Chirality App · Developing the working environment

Working surface · First T3 frontend · 21 December 2026

A person has just corrected an agent. Can they change what the next
agent will encounter, try the change and carry away a working method?
Start with **Engineer the environment**. Someone who wants only the
method can read it and close the App. Someone who wants to change the
App can build it from the same sources and try the alternative separately.

## Basis

[PR #464](https://github.com/sgttomas/chirality-app/pull/464) records
acceptance of [the complete PRD, sections 1–7](https://github.com/sgttomas/chirality-app/blob/833bc3afa862978c32da48ee058dfb772d55de7f/docs/PRD.md)
at `fa91ec9706731c17fd7382008a7d39bbf184738f`, merged as
`833bc3afa862978c32da48ee058dfb772d55de7f`. The owner's subsequent
direction commissions the frontend and its decomposition together
and retires the earlier App completely, allowing breaking changes.
The [current PRD](../../docs/PRD.md) applies that decision. The
frontend requirements and the conditions on offered interactions remain
in force. The broader intentions and experiments guide design and use.

The old eight packages, 37 deliverables and seven modules close together.
The [earlier project](https://github.com/sgttomas/chirality-app/tree/833bc3afa862978c32da48ee058dfb772d55de7f/execution)
keeps their contracts, needs, sources and checks. No old ID is reassigned.
This undertaking carries forward the project's review and main-health
rules. Its build has no Engine, Tauri, old profile, installer or migration
dependency. Retiring source confers no right to delete anyone's data.

The structure below is a proposal for the owner to decide together with
the runnable implementation. The change record identifies the exact
revision examined and the decisions taken. The original decomposition used
[software-decomp](https://github.com/sgttomas/chirality-library/tree/ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f/workflows/software-decomp)
in Library 3.11.0. Project tools and supplied Skills now use the edition
pinned in [library.json](../../methods/library.json).

## Structured scope of work

[ScopeLedger.csv](ScopeLedger.csv) is the structured scope and ledger.
Each row names a single home. `IN` covers the first frontend and the
means to build and examine it. `OUT` identifies work excluded here.
`TBD` marks a choice in PRD section 7. Keeping a method, making a copy
available to a provider and allowing an executable workflow to run
remain separate decisions. Only the first is an App operation here.

Sources use requirement, intention, experiment or section identifiers
in the current PRD. `R` is the owner's retirement decision in section 3.
`A` cites the [project instructions](../../AGENTS.md).
INT-01 requires an independent way in. REQ-05 and section 5 bind a
host operation to its destination and authority. REQ-06 keeps the source
of a supplied method identifiable. REQ-07 puts executable definitions
and runs on their chosen server. REQ-08 requires a way to examine and
recover the interface itself. The PRD leaves the file
format, integration points and internal boundaries to this design.

## Vocabulary map

| CanonicalTerm | Synonyms | Notes |
| --- | --- | --- |
| Skill | Readable method | A package headed by `SKILL.md`. Each supplied Library package includes `execution.json`. |
| Workflow | T3 executable program | A server can evaluate a definition before any run. |
| Case | Comparison | The two arrangements, questions, observations and decision the person chooses to keep. |
| Message | Brief, opening request, reply | Text the person can inspect separately from the whole case. |
| Draft | Unsent composer text or local edit | The destination distinguishes these. T3 controls persistence of composer drafts. |
| Direct instrument | Offline file, Skills workspace | One interaction with two entry points. |
| Host | T3 desktop and its selected environment | A connection or a name alone grants no operation. |

## Objectives

| ObjectiveID | Outcome | Check and carrier |
| --- | --- | --- |
| OBJ-013 | Choose a particular method, understand its limits and keep a variation. | DEL-09-01 and DEL-09-02 compare the package with the source, try conflicting names and reopen a separate edit. |
| OBJ-014 | Change what another participant encounters and try the result outside the original chat. | DEL-09-03 changes one condition and tests a near miss. DEL-09-02 provides the independent entry. |
| OBJ-015 | Return to the intended work and decide what to supply or run. | DEL-10-01 and DEL-10-02 exercise the real client at a chosen destination with competing work present. |
| OBJ-016 | Obtain and examine the intended build and recover from a bad change. | DEL-11-03 exercises tools on small inputs. DEL-11-01 and DEL-11-02 compare the assembled results and challenge the checks. |
| OBJ-017 | Ask about particular cells of a workbook and see what changed in it, with editing left to its owning program. | DEL-10-03 compares each known edit with the differences listed and the quoted cells with the message received. |
| OBJ-018 | Recognise and read one application, whichever of its tools is open. | DEL-10-04 photographs the assembled client in light and dark and tries it with a person’s own theme, font and list. |
| OBJ-019 | Ask about a passage in a PDF or Word document from T3’s viewer without altering the file. | DEL-10-05 selects passages across single and virtualized pages, attachments and limits, and checks what the message receives. |

## Packages

| PackageID | Name | ScopeDescription |
| --- | --- | --- |
| PKG-09 | Methods and direct work | Prepare, inspect and vary a method, conduct a comparison and leave with files. Stops before any host operation. |
| PKG-10 | Work in the host | Locate the project, conversation, composer and native workflow controls. Point to cells and changes in T3’s workbook viewer. Point to passages in T3’s PDF and Word viewers. Give the whole client one appearance. Leaves services, accounts and execution with T3. |
| PKG-11 | Delivery and verification | Combine the sources, check what a person can trust, account for the retirement and keep changes reviewable. Excludes distributing a desktop. |

## Deliverables

[Deliverables.csv](Deliverables.csv) specifies each bounded result,
responsibility, artifacts, coverage and context. The phase hints order
the examinations. DEL-09-01 uses an independently obtained release
export and locked catalogue dependencies. DEL-11-03 then prepares
the renderer, compiler and browser fixtures. They can be exercised with
a minimal control and the original pinned client. Each reader and
composer deliverable declares what it needs from those tools.

PKG-09 supplies a conflicting copy and a stand-in for IF-29. PKG-10
supplies the client fixtures and real composer integration. DEL-11-01
compares both assembled outputs after the two paths join. DEL-11-02
checks the whole route. Replacement of the old product and checks lands
together. No coupled core is needed.

## Examination and Integrated Path

| DeliverableID | What to observe | Repeat cost |
| --- | --- | --- |
| DEL-09-01 | Derive all entries from the release. Corrupt a companion or execute bit. Check that the original remains usable. | Cheap, local files |
| DEL-11-03 | Render a minimal control without the desk, reject a type error and run the pinned client fixtures without App integration. | Cheap local controls and an isolated browser |
| DEL-09-02 | Find two namesakes, decline an edit, then export a second version and read it in a clean window. | Cheap, offline browser |
| DEL-09-03 | Move a cue. Capture an IF-29 action with a test receiver. Vary a saved case without carrying private notes into either message. | Cheap to replay. Actual practitioner value needs a second use. |
| DEL-10-01 | Open Skills beside the chat (and via `/skills`), visit the full Skills page without a conversation and visit Workflows; change the available environments. | Repeatable client fixtures. An authorized interrupted server run needs separate evidence. |
| DEL-10-02 | Add a skill, prepared brief or Workflow quote to an empty or started unsent composer; try duplicate provider copies, user-level links, oversize text, changed contents or destination; observe refusal and absence of a send. | Repeatable client fixtures and replay agent |
| DEL-10-03 | Quote cells, change one input in a copy and compare. Insert a row. Type a number over the formula that gave it. | Cheap with written workbooks. A save by the owning program and a real server need separate evidence. |
| DEL-10-04 | Open a thread that waits for an answer, in light and dark. Pick another theme and font, then return. | Cheap with a replayed conversation. Whether it suits long work needs a person’s use. |
| DEL-10-05 | Select text in PDF and Word files, across scrolled-off pages, attachments, narrow panels and right-to-left text; refuse unreadable or oversize selections; reload, switch and close. | Cheap with generated PDF and Word files. Desktop PDF viewer and live agent use need separate evidence. |
| DEL-11-01 | Compare clean web and offline outputs, their inputs and host version. Change one asset and reject it. Restore the bundled interface on an isolated host. | Build per relevant change. Native restoration and upstream updates at qualification. |
| DEL-11-02 | Compare a documentation change with a method or build edit. Require a missing input, a failing check and an interrupted main run to remain visible. | Cheap local controls. Hosted runs for actual changes. |

**Integrated path.** App integration owns the combined check. Open an
existing thread, go to Skills and vary one instruction. Inspect the
opening message, return to the thread with its original unsent text,
and use an eligible draft only by deliberate choice. No turn starts.
Visit Workflows with the feature off. Open the saved case in the offline
file and change a premise without T3 or the originating conversation.
The same failure must remain visible after later changes to the catalogue,
host patch or build. Compare the task with stock T3 and ordinary files
before drawing conclusions about upkeep.

## Product Structure

Full form, in dependency order. A steward answers for the contract App
relies on, including adoption of a supplier revision. External suppliers
retain their own implementations. The seven local modules are proposed
for this undertaking. No dependency-order departures.

| ModuleID | Name | Responsibility | Hides | StewardPackageID | DependsOn | Runtime | Standing | HighConsequence | Locations | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| MOD-08 | Library | Supply the selected method sources, tools and conditions. | Library authoring and publication. | PKG-09 | none | Source files | external | yes | External Library | Exact revision in `methods/library.json`. |
| MOD-09 | T3 Code | Provide ordinary development tools, conversations, workflow services and frontend selection. | Account, provider, storage and execution mechanisms. | PKG-10 | none | Desktop, web client and server | external | yes | External T3 Code 0.1.17 | Web sources in `frontend/upstream.json`. |
| MOD-10 | Method preparation | Derive the readable collection from the verified Library edition. | Verification, original locations, conversion and conditions of use. | PKG-09 | MOD-08 | Node at build time | proposed | yes | `methods/` | Generated data stays outside discovery. |
| MOD-11 | Direct instrument | Keep editable alternatives, material to share and private observations distinct. | Selection, comparison, editing and file operations. | PKG-09 | MOD-10 | Browser | proposed | yes | `frontend/desk/` | Offline and hosted entries compile the same interaction. |
| MOD-12 | Host interaction | Bind the direct instrument to navigation, native run controls and a chosen composer. | Route, workspace and draft identity, availability and transfer. | PKG-10 | MOD-09, MOD-11 | T3 web client | proposed | yes | `frontend/host/` | Owns shared `AddToMessage.tsx`. No service or provider changes. |
| MOD-14 | Workbook view | Show what a cell holds, quote chosen cells and list what changed between two versions. | Alignment of moved rows and columns, saved results, the previous save, drawing and the text of a quote. | PKG-10 | MOD-09, MOD-12 | T3 web client | proposed | yes | `frontend/workbook/` | Reuses `AddToMessage.tsx` from MOD-12. Reads through T3’s viewer. Never writes a workbook. |
| MOD-15 | Look | Give the whole client one appearance in light and dark. | Colours, type and the marks that tell a person’s words, answers and waiting work apart. | PKG-10 | MOD-09, MOD-11 | T3 web client | proposed | yes | `frontend/look/` | Reads the desk’s colours and typefaces. Changes no behaviour. |
| MOD-16 | Document quotes | Select passages in T3’s PDF and Word viewers and add them to the unsent message. | Selection tracking across unmounted pages, soft-hyphen cleanup, limit checks and toolbar placement. | PKG-10 | MOD-09, MOD-12 | T3 web client | proposed | yes | `frontend/document/` | Reuses `AddToMessage.tsx` from MOD-12. Reads through T3’s viewers. Never writes a document. |
| MOD-13 | Assembly | Produce the two outputs and check the desktop pairing. | Source composition, packaging and verification of the copy being offered. | PKG-11 | MOD-09, MOD-10, MOD-11, MOD-12, MOD-14, MOD-15, MOD-16 | Node and local build tools | proposed | yes | `tools/`, `frontend/artwork/` | The offline path omits MOD-09, MOD-12, MOD-14, MOD-15 and MOD-16. |

The catalogue, direct workspace and host interaction are kept apart
because a missing companion, an accidental disclosure and a wrong draft
need different remedies. The host supplies display labels
and a draft action to the desk. Display language cannot alter message
contents or the interpretation of a saved comparison.
The desk can present it for one message. The host rechecks the target.
Without a host the action is absent and the person can still work directly.
The App controls which text it offers and which writes it requests. A
person chooses download locations. T3 owns ordinary draft persistence.
A saved competing edit can be detected. Unsaved concurrent writes and
later user placement of exported files remain outside this guarantee.

Tests, type declarations, CI, root manifests, licences, instructions and
project records are shared engineering inputs outside the shipped modules.
Track their affected work through the local needs and check pointers.
Review the consequence of a change wherever it is made, including
patches, copied assets and locks. A folder name alone confers no clearance.
A code path in a locality identifies a relevant input, output or check.
Allocation identifies authorship. A reader of a pin or test is not
another maintainer of its provider. MOD-09 denotes the original host.
The local changes applied to that host belong to MOD-12 for navigation
and composer behaviour, MOD-13 for names, marks and build settings,
MOD-14 for the workbook viewer, MOD-15 for appearance and MOD-16 for document quotes.

## Interface Register

`in step` follows the named counterpart. `free` changes with its callers.
`versioned` retains a readable earlier form. Each interface has one definer.

| InterfaceID | ProviderModuleID | Kind | Offers | MustHold | DefinedBy | ChangeRule | Standing |
| --- | --- | --- | --- | --- | --- | --- | --- |
| IF-23 | MOD-08 | cross-repository | Library catalogue, files, roles and licences | Read the selected release, indexed resources, authority limits and executable bits together. | [Library](https://github.com/sgttomas/chirality-library) | in step with Library pin | exists |
| IF-24 | MOD-09 | process | Custom frontend and restore | The person chooses the trusted directory for a matching desktop. Restoring the bundled UI does not roll back work. | [Desktop facility](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/custom-frontends.md) | in step with host | exists |
| IF-25 | MOD-09 | in-process | Host navigation, draft and workflow controls | Identify destination within its environment. A definition, a run, a choice and an observed effect are different. | [Web client](https://github.com/pingdotgg/t3code/tree/7d83e0cad934e53da313b1e4e410695d9706669d/apps/web) | in step with host | exists |
| IF-26 | MOD-10 | stored format | Readable Skill collection | Identify edition, origin, kind, name and path. Verify the package digest and retain the original files, licence and execution conditions. No tool pre-approval. Reject an incomplete basis. | `methods/catalog.mjs` | in step with IF-23 | proposed |
| IF-27 | MOD-11 | stored format | Edited text and package export | Keep edited status and attribution. Reopen a saved entry within the same limit. Namesakes stay distinct. A ZIP keeps the entry and companions under `skills/<name>/` with licence and source record at the root. A loose file cannot imply their presence. | `frontend/desk/skills.ts` | in step with IF-26 | proposed |
| IF-28 | MOD-11 | stored format | Comparison case | Validate the entire case before replacing work. Keep each observation with its question, inputs and decision. | `frontend/desk/encounter.ts` | versioned | proposed |
| IF-29 | MOD-11 | extension point | Draft action | Render only for explicit message text, with the skill it came from when there is one. No background action, case, answer key or implicit provider. | `frontend/desk/DraftAction.tsx` | free | proposed |
| IF-30 | MOD-12 | in-process | Entry to Skills and Workflows | Open Skills in T3’s right panel beside an active conversation (sidebar, right-panel Add menu, command palette and `/skills`) and open the full Skills page when no conversation is open. Develop a workflow opens the supplied `create-workflow` Skill from Workflows or the palette, even with Labs off. Show the active workflow server even when only one is available. Preserve the originating environment, project, thread, unsent text, attachments and reading state. A named unavailable server cannot fall back to another. The sidebar, palette and route preserve the full environment ID and distinguish Skills from run or file views. Carry the origin through definition and run views. Respect the unsaved-file prompt. Navigation grants no execution. | `frontend/host/navigation.patch` | in step with IF-25 | proposed |
| IF-31 | MOD-12 | in-process | Deliberate transfer to composer | Recheck IF-30 identity, session, live composer readiness and persisted baseline before writing. Allow joining an empty or started unsent draft as a removable quote via `addReviewComment` carrying a brief provenance note so the agent receives the text the person read (prepared briefs enter empty drafts as plain editable text, and started drafts as a removable quote), leaving existing words, attachments and settings untouched. Identify a Workflow quote by server and file state or by the observed run, version and status. Show whether the item is in the message so it can be removed without duplicating it, and show the destination when the panel is maximised. Refuse oversize (`32,000` quote / `120,000` expanded message including attachments / `200` context records), busy, ambiguous or conflicting drafts plainly without truncation and keep Copy available. No silent retargeting, turn start or automatic retry. | `frontend/host/DraftReceiver.tsx` | in step with IF-25 | proposed |
| IF-32 | MOD-13 | command line | Independent HTML build | Build from the same direct sources. Open without a server, a profile, a conversation or an agent. | `tools/offline.mjs` | in step with IF-26 | proposed |
| IF-33 | MOD-13 | command line | Assemble and verify a frontend | Match tag and lock at assembly. Retain notices and a digest outside the build. Verify all files and actual desktop version before trust. Never replace in place. | `tools/README.md` | in step with IF-24 | proposed |
| IF-34 | MOD-14 | in-process | Cells and changes from T3’s workbook viewer | Quote only cells the person selected or changes they asked for, as shown when added, with file, sheet and range. No send, no write to a workbook and no claim of a revision or a current calculation. Keep entered and recalculated differences apart. Show the results the file was saved with and name versions by its save date. Use the viewer’s engine and file limits, and refuse a workbook it reads only in part. | `frontend/workbook/viewer.patch` | in step with IF-25 | proposed |
| IF-35 | MOD-15 | in-process | Chirality’s appearance of T3’s client | Set T3’s own named values and style the marks its pages already carry. Yield to a theme, font or row arrangement chosen in Settings. Hide no control and no state. A mark that T3 renames leaves its own appearance. Keep text readable against each surface it stands on. | `frontend/look/look.patch` | in step with IF-25 | proposed |
| IF-36 | MOD-16 | in-process | Passages from T3’s PDF and Word viewers | Quote only highlighted text (dropping invisible soft hyphens) from T3’s PDF and Word viewers, naming the file or attached file and every viewer page touched, gathering unmounted pages from the engine and refusing uncertain ends, unreadable pages, oversize selections or unclosed code blocks plainly with nothing added. No send, no OCR and no write to a document. | `frontend/document/document.patch` | in step with IF-25 | proposed |

## Allocation

| DeliverableID | Landing | Treatment |
| --- | --- | --- |
| DEL-09-01 | adds MOD-10, defines IF-26 | Compare with the exact upstream edition. |
| DEL-09-02 | adds MOD-11, defines IF-27 | Provide selection, file actions and the direct entry. |
| DEL-09-03 | changes MOD-11, defines IF-28 and IF-29 | Integrate the comparison and reviewed brief after basic editing. |
| DEL-10-01 | adds MOD-12, defines IF-30 | Exercise navigation with the draft action absent. |
| DEL-10-02 | changes MOD-12, defines IF-31 | Supply the action through IF-29 for Skills and from native Workflow views for quotes. Recheck the return route. |
| DEL-10-03 | adds MOD-14, defines IF-34 | Exercise in T3’s own file panel and composer. Repeat T3’s viewer checks on the changed viewer. |
| DEL-10-04 | adds MOD-15, defines IF-35 | Exercise in the assembled client with T3’s own settings. Repeat T3’s checks on the changed list and settings. |
| DEL-10-05 | adds MOD-16, defines IF-36 | Exercise in T3’s own file panel, attachment preview and composer. Repeat T3’s checks of both viewers on the changed client. |
| DEL-11-03 | adds MOD-13, defines IF-32 | Prove the offline builder on a small fixture and the pinned client tools independently of either finished interface. |
| DEL-11-01 | changes MOD-13, defines IF-33, removes predecessor MOD-01 through MOD-07 bindings | Join the actual views and check both outputs at the selected revisions. |
| DEL-11-02 | none | Exercise the controls outside the shipped product. |

- MOD-11 order: DEL-09-02 > DEL-09-03

  Two deliverables in PKG-09. Repeat the reader, editor and export checks after changing
  the shared view or case state.
- MOD-12 order: DEL-10-01 > DEL-10-02

  Two deliverables in PKG-10. Repeat the host route with an existing draft and an
  unavailable destination after wiring the action.
- MOD-13 order: DEL-11-03 > DEL-11-01

  Two deliverables in PKG-11. The early renderer and compiler controls
  run before either product view. Rerun them after joining the two
  entries, selecting the sealed web directory and verifying the copy.
- The integration owner reconciles shared package scripts, lockfile,
  browser tests, guidance and checks once at the assembled revision.
  Changing either source pin repeats the affected downstream comparisons.
  DEL-11-01 joins the two paths. DEL-11-02 exercises the assembled checks.
  DEL-09-01 regenerates the catalogue from the pin. DEL-09-02 then
  DEL-09-03 exercise that data in the same workspace. DEL-10-01 then
  DEL-10-02 amend the shared host patch and combine their tests. Use
  the workspaces and fixed fixtures described in the decomposition
  before packaging. DEL-11-03 supplies the initial lock and scripts.
  DEL-11-01 reconciles them with the real inputs, regenerates the lock
  on dependency changes and repeats the affected caller tests.
  DEL-11-02 checks both configurations at the same revision.

The whole predecessor at [833bc3afa](https://github.com/sgttomas/chirality-app/tree/833bc3afa862978c32da48ee058dfb772d55de7f)
is retired under DEL-11-01. Its MOD-01 through MOD-07 bindings and
IF-01 through IF-22 do not survive as runtime or compatibility obligations.
DEL-11-02 replaces the checks for the removed product with checks against
the two current outputs. Release and historical source tags remain intact.

## Coverage and telemetry

Revision 2 · 21 December 2026. All scope items have a package home.
Each included item maps to a deliverable. Each objective has a check.

| Measure | Result |
| --- | --- |
| ScopeItemCount | 58 (43 IN, 5 OUT, 10 TBD) |
| PackageCount | 3 |
| DeliverableCount | 11 |
| ObjectiveCount | 7 |
| UnassignedScopeItems | 0 |
| ScopeItemsWithoutDeliverableMapping | 0 |
| UnmappedObjectives | 0 |
| ContextEnvelopeCounts | S 0, M 11, L 0, XL 0 |
| ModuleCount | 9 |
| InterfaceCount | 14 |
| ModulesWithoutSteward | None |
| InterfacesWithoutOneDefiner | None |
| ContendedModulesWithoutTreatment | None |

| ContendedModules | Deliverables | Packages | Treatment |
| --- | --- | --- | --- |
| MOD-11 | 2, DEL-09-02 then DEL-09-03 | 1, PKG-09 | Repeat reader and variation checks after the shared view changes. |
| MOD-12 | 2, DEL-10-01 then DEL-10-02 | 1, PKG-10 | Recheck native routes with the draft action present. |
| MOD-13 | 2, DEL-11-03 then DEL-11-01 | 1, PKG-11 | Prove the tools separately, then check the actual outputs and callers. |

## Open issues

- **Product choices (10).** SOW-177 through SOW-186 correspond to OQ-01
  through OQ-08, OQ-10 and OQ-11. The PRD records the decision holders.
- **Qualification (5).** DEL-10-05 needs T3’s desktop choosing PdfViewer
  (a browser’s own PDF plugin cannot be observed) and live agent use
  beyond simulated and replayed servers. DEL-10-03 needs workbooks saved by Excel and a
  live agent for claims beyond files replaced on a real server and a
  replayed one. DEL-09-03 needs practitioner evidence to
  establish comparative value. DEL-10-01 needs a live server and receiver for
  claims beyond the controlled restart and local receiver comparison.
  DEL-11-01 needs the actual desktop pairing for restoration and for each
  supported update. Simulations cannot settle these questions.

## Decisions

**Retirement.** The owner ended support for the previous product.
SOW-166 removes its active bindings. SOW-172 excludes migration.

**Order.** The initial proposal required final packaging tools to check
the views that would themselves be required for final packaging.
DEL-11-03 separates the early tools under SOW-161, SOW-165 and SOW-168.
This adds no product scope. The owner decides on this allocation with
the rest of the structure.

**Workbooks.** Editing stays with the program that owns a workbook.
REQ-09, SOW-187 to SOW-189 and DEL-10-03 add to T3’s viewer what it
lacks for asking about cells and following a change. This adds product
scope, which the owner accepts or declines with its implementation.
The owner then asked why App should have a workbook apart from the one
the person works with. So it shows the saved results and offers the
previous save by its date, in place of its own calculation and history.

**Appearance.** The owner chose the look from drawn alternatives in
December 2026. No requirement held it, so nothing was due. REQ-10,
SOW-190, SOW-191 and DEL-10-04 now do.

**Documents.** Delegated decision under `AGENTS.md` (December 2026).
REQ-11, SOW-192, SOW-193 and DEL-10-05 cover T3’s PDF and Word viewers
only. Presentations and speaker notes are left out: T3 0.1.17 draws slides
on `<canvas>` without a selectable text layer, and although
`@betteroffice/pptx` exposes `SlideDisplayList`, adding a text layer goes
beyond extending what T3 supplies. Sandboxed `.odt`, `.odp` and `.rtf`
iframes, OCR, writing into documents and server changes are also out.
`BrowserDocumentFrame.tsx` stays unchanged so browser users keep Chrome’s
built-in PDF viewer while T3 desktop uses `PdfViewer`.

Build the smallest extension to the selected client. An offline entry
lets another person change the case without recreating a conversation.
A draft is a useful stopping point because the person can inspect it
where it would be sent. A new catalogue does not imply a new installation.
Keep build authority separate from authority to load a specific directory.

## Companion inventory

| File | Role | Contents |
| --- | --- | --- |
| [Deliverables.csv](Deliverables.csv) | Authoritative companion register | Results grouped by package and examination order |
| [ScopeLedger.csv](ScopeLedger.csv) | Authoritative companion register | Scope, source, disposition and mapping |
| [ContextBudgetQA.csv](ContextBudgetQA.csv) | Authoritative companion register | Size, risks and ways to bound the work |
| [PRODUCT_STRUCTURE.md](../PRODUCT_STRUCTURE.md) | Derived setup copy | Modules, interfaces and allocation from this document |

The two files under each deliverable hold its contract and needs.
Query reports, coverage summaries and screenshots are derived views.
