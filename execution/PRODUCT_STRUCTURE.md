# Chirality · How the parts fit together

Setup copy of [the frontend decomposition](_Decomposition/DECOMPOSITION.md#product-structure).
The three sections below are maintained in the main document.
The project check requires their content here to match exactly.
The first complete path runs from an identified method to a decision
about what to place in a draft. The person may instead leave with a file.
Only the host path needs T3.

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
