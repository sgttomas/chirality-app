# Chirality App · Software decomposition

**Working surface · Group 3 · 13 December 2026**

The first thing a person should be able to try is a change of mind. Put
two accounts of the same matter side by side. Try joining them for one
purpose. Change the original while considering another proposal. Can
you discard the proposal, keep your own edit and continue without an
agent? Can the same encounter become something a colleague can develop
quite differently?

The first experiment is deliberately small. Its purpose is to give people
room to develop their own instruments. The App should distinguish the
subject of a proposed change from the work as it stands now. Ordinary
programs, project files and the agent can supply the rest until use
exposes a specific loss. No new editor, generated-code runtime or live
connection is selected here.

- [Packages](#packages) divide the work into eight domains with 37
  [deliverables](#deliverables). Verification begins on today's desktop.
- [Product Structure](#product-structure), the [Interface Register](#interface-register)
  and [Allocation](#allocation) show where changes land and what must hold.
- [Examination and Integrated Path](#examination-and-integrated-path)
  gives the checks, including the first direct use.
- [Open issues](#open-issues) identifies what still needs evidence or a decision.

Group 1 is confirmed at [`df45e9a5906e31e68d440b63d9a24e80ae61e954`](https://github.com/sgttomas/chirality-app/tree/df45e9a5906e31e68d440b63d9a24e80ae61e954/execution/_Decomposition)
in [PR #441](https://github.com/sgttomas/chirality-app/pull/441). Its scope
statements, sources, classifications, objectives and vocabulary stand.
The owner confirmed group 2 in full at [`56070bd6e1ce7b5fb4c66ad6e6180f1f166b85e3`](https://github.com/sgttomas/chirality-app/tree/56070bd6e1ce7b5fb4c66ad6e6180f1f166b85e3/execution/_Decomposition),
including the four recommendations. Keep the current Engine baseline for
separable work. Keep the study out of production. Isolate the rules for
working alternatives in a dependency-free package. Retain independent
review across all seven modules. These decisions leave the product
questions and the separate decision on #437 with their owners.

## Basis

| Item | Standing |
| --- | --- |
| Product | [`docs/PRD.md`](../../docs/PRD.md) at [`bad07ffdb141a3fa67c132b655d49ab59a8c3d58`](https://github.com/sgttomas/chirality-app/blob/bad07ffdb141a3fa67c132b655d49ab59a8c3d58/docs/PRD.md) on App `main`. |
| Decision | [PR #440, checkpoint B](https://github.com/sgttomas/chirality-app/pull/440). Accepted in full at `22a5c3af36847683b020a9a790cae46c1492cef8`. The reviewed and merged PRD share Git blob `d72b0f45b1adf5e9321800a1f8c946b4b2950064`. Supersedes [#438](https://github.com/sgttomas/chirality-app/pull/438). |
| Extent | All seven sections, no annexes or portions withheld. Section 3 limits this undertaking. Section 4 states desktop requirements. Section 5 gives intentions and conditions, §6 proposed trials and §7 open decisions. Their standing is unchanged. |
| Shared conditions | Preserve App and supplier authority, direct entry without an agent for every App-provided direct instrument, the supplied Library and existing work. Execution is subject to OQ-03. The original joint decision with Engine applied at that basis. See [current ownership](#transition-to-t3-code). |
| Method | [`software-decomp`](https://github.com/sgttomas/chirality-library/tree/ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f/workflows/software-decomp) · `kind=workflow`, `source=bundled`, `sourceRootId=chirality-root`, `name=software-decomp`, role `WORKING_ITEMS`. Selected Library `library-v3.11.0` at `ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f` for this work. App continues to ship the edition in [library.json](../../apps/desktop/library.json). |
| Work record | `execution/_Decomposition/`. The pull request records each human decision at the corresponding examined commit. See [the checkpoint record](https://github.com/sgttomas/chirality-app/pull/441) for the two confirmations and the final disposition. |

### Transition to T3 Code

The 37 deliverables and live modules describe the Engine-based undertaking.
Its basis and source line ranges above remain historical references.
[The current PRD](../../docs/PRD.md#4-desktop-requirements) preserves
REQ-01 through REQ-04, including continuity from Engine 0.5.0. REQ-05
through REQ-08 and OQ-09 through OQ-12 concern the T3 transition. No production
allocation for the new frontend follows from these tables.

After [Engine closeout](https://github.com/sgttomas/chirality-engine/blob/c1ec19b7f59ef264c0c97d75c8042aa5941bf7e5/CLOSEOUT.md),
App and the owners of affected operations examine any replacement for
shared behaviour. Work changing Engine itself still needs authority from
its owner. The decision brief in DEL-08-03 follows the current open
decisions, including migration, frontend value, skills and support.

Ledger references marked `T` point to stable sections of the [current
transition requirements](../../docs/PRD.md). The adjacent `P` ranges
retain the original basis. Rows SOW-009 and SOW-011 describe the
Engine-based desktop. T3 maintains its own conversations and run state.

### Additional direction and sources

The owner commissioned decomposition of the rebuilt App, setup from the
accepted result and early development of the verification environment.
Keep independent review in force. Treat existing implementation as evidence
of the starting point. The owner confirmed the division of work and
product structure against the group 1 scope.

The [scope ledger](ScopeLedger.csv) cites sources by line number at the
revisions above. For instance, `P:293-296 INT-01` points to the direct
entry condition in the accepted PRD. Each range belongs to the source
named by the letter before it.

| Key | Source and use |
| --- | --- |
| `T` | Current PRD transition conditions. Use the named question or section for current ownership. |
| `P` | Accepted PRD. Its examples illustrate an outcome. They do not commission every editor or specialist application they describe. |
| `A` | [App standing instructions](../../AGENTS.md) at the App basis. Existing constraints on delivery, verification and permissions. |
| `E` | The owner's environment direction recorded on this PR, interpreted through [software activation](https://github.com/sgttomas/chirality-library/blob/ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f/workflows/project-setup/resources/software-activation.md) at the selected Library revision. Line numbers refer to that resource. These rows concern how we build App. |
| `S` | [Current project setup](https://github.com/sgttomas/chirality-library/blob/ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f/workflows/project-setup/resources/current-project.md) at the same revision, for the commissioned setup work. |

The [desktop guide](../../apps/desktop/README.md), sources at the App
basis and the [specification at the Engine pin](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/SPEC.md)
inform the observations below. [PR #437](https://github.com/sgttomas/chirality-app/pull/437)
is a concurrent proposal. [PR #413](https://github.com/sgttomas/chirality-app/pull/413)
removed the earlier v4 project. Its historic assignments do not carry over.
All identifiers below are local to this decomposition.

## Structured scope of work

Each row of [ScopeLedger.csv](ScopeLedger.csv) is one scope item. Read its
status together with its stated action.

- **IN** covers the desktop requirements, binding limits, the work of
  developing and examining the intentions, and the agreed engineering
  foundations. Where the action is to investigate, the result may be a
  decision to keep an ordinary tool. No specific integration, trial
  participant, capability in a supplier or release is presumed.
- **OUT** records an explicit exclusion for this undertaking. It does not
  constrain a future undertaking.
- **TBD** identifies a choice that remains open. The work of finding out
  can be in scope while the resulting product commitment is undecided.

For example, someone might want to work with a network of relationships.
Exercising that use belongs here. A dedicated graph editor, its storage
format and a shared Engine implementation remain choices. The same
distinction applies to tables, images, drawings, space and time. Workflow
comes first. Classifier is an advanced use to investigate after experience
has accumulated. Neither determines the catalogue.

### One way to read across the scope

An engineer shares a layout that assumes two teams can work in one
corridor at different times. An operator asks whether the arrangement
still holds during an outage. The person can try withdrawing just that
assumption (SOW-056), distinguish a change in conditions from a limit
that always applied (SOW-057), and follow any correction back to the
decision that relied on it (SOW-082). A further use might call for a
rehearsal that a colleague can alter (SOW-071). The operator's authority
and evidence of what happened stay with the work that supplies them
(SOW-099 through SOW-101).

This distinction matters at the start. Trying a different arrangement
on a copy can tell us something even if a live edit is unavailable. It
cannot establish that an operator agreed to change the plan. The example
draws on P:59-64, 144-148 and 569-599.

### Reading the ledger

| Rows | Work or boundary | Count |
| --- | --- | ---: |
| SOW-001–008 | Purpose, independence and platform | 8 |
| SOW-009–018 | Explicit exclusions | 10 |
| SOW-019–046 | Desktop with an agent, including developing workflows | 28 |
| SOW-047–064 | Direct work, relationships, alternative accounts and translation | 18 |
| SOW-065–076 | Developing, teaching and passing on instruments | 12 |
| SOW-077–082 | Following a question through the work and back | 6 |
| SOW-083–092 | Classification after experience | 10 |
| SOW-093–108 | Authority, recovery and evidence of value | 16 |
| SOW-109–116 | Open decisions, in PRD order | 8 |
| SOW-117–135 | Existing engineering constraints and enabling work | 19 |

**135 items.** 117 IN, 10 OUT and 8 TBD. All 117 IN items have a source
and an objective. A TBD row names the objective its resolution would
affect. Every row has one accountable home. Only IN rows map to deliverables.

## Objectives

The ledger maps each item to a primary objective. These are outcomes to
test, including questions the undertaking must be able to answer. See [Examination and Integrated Path](#examination-and-integrated-path) for their checks and carriers.

| ObjectiveID | Statement | Notes |
| --- | --- | --- |
| OBJ-001 | A person starting with a fresh profile can reach a first reply, recover from cancellation and renew an expired login for each offered harness. | Only a person can establish the live browser handoff. |
| OBJ-002 | A person can direct work to the intended project, thread and harness, identify where delegated work came from, and check what persisted after Stop or restart. | Distinguish the actual effects from the history available to that supplier. |
| OBJ-003 | A person can choose a method by its source, vary it privately, reject a change or keep a version another thread can use without altering the Library. | Include identical names and changed contents at one path. |
| OBJ-004 | A person can begin and continue directly, take up or set aside an agent contribution and leave without adopting a method or keeping a product. | For every App-provided direct instrument, include first launch without setup. |
| OBJ-005 | A person can use a relationship as one part, vary it independently and discover what is lost when the whole is reused or expressed differently. | Try a case where a useful simplification ceases to hold. |
| OBJ-006 | Someone can challenge the assumptions behind a choice, find who could change it and establish whether a warranted correction reached the work. | Include an unstated dependency or an expectation nobody accepted. |
| OBJ-007 | While doing the job, someone can change how an instrument is made. A recipient can test a preserved interaction or originate a different practice and a way to teach it. | Evaluate preservation and new uses separately. A successful departure can coexist with a failed handoff. |
| OBJ-008 | A person can try and revise a distinction, recognize what went unexamined and judge whether classification helps more than a fresh query. | Include the cost of false leads. No continuing service follows. |
| OBJ-009 | A person can identify what a proposed operation concerns, decline it without losing work and determine what is known to have happened through each offered route. | A selection, saved artifact or successful call cannot establish authority or all its effects. |
| OBJ-010 | The team can distinguish what a practitioner valued, what the arrangement contributed and what the App added over familiar tools with equal help. | An honest outcome may be to retain the familiar route. |
| OBJ-011 | The project can identify what it ships and verify the desktop, its external components and its supported platform at the revisions actually used. | Include release identity and resource integrity. A replay leaves live sign-in open. |
| OBJ-012 | A developer can discover which constraints a change affects, obtain repeatable evidence and see a credible wrong implementation rejected or referred for judgment. | This includes checking the verification environment itself. It preserves today's independent review and owner decisions. |

## Vocabulary map

| CanonicalTerm | Synonyms | Notes |
| --- | --- | --- |
| App | Chirality App, scratchpad | Owns the general workspace for the person. The desktop is the implementation under examination. |
| Instrument | Tool, means of working | A method, workbook or entire program can be an instrument in use. |
| Direct work | Working by hand, working alone in an instrument | The person can act without an agent turn. An agent may have prepared the environment. |
| Primitive | Reusable part | Relative to the composition. A personal use creates no promise to support an interface. |
| Relationship | Correspondence, pairing, rule connecting parts | Can be selected, tried or withdrawn separately. A network is one possible representation. |
| Application kernel | A starting point for another application | Relative to what the recipient can develop. An interaction can survive a complete change of implementation. |
| Workflow | Project or Library method | First instrument. Distinguish a draft, a discoverable method, selection by path and the text supplied. |
| Classifier | A distinction exercised on cases | May begin by example. A correction, a rule change and permission to train are separate. |
| Engine | Chirality Engine | External provider of harness access, application operations exposed to agents and reusable interactions. |
| Harness | Supplier agent software | A thread uses an offered harness. Supplier controls and limits still apply. |
| Assignment | Work given to another thread | Distinct from a harness subagent started by a thread and from a person's current authority. |
| Owning program | Application responsible for the work | Decides what its objects mean, what it can change and what it can establish after interruption. |
| Proposal | Suggested change | Inspectable before application. A saved copy, current live state and permission to edit can differ. |
| Project record | Governing files and declared needs | Distinguish a declared dependency, an inference and silence. Queries are views of the project's records. |
| Environment | Working environment or development environment | The former serves the practitioner. The latter constrains and verifies the people and agents building App. |
| Verification gate | Required checks and review routing | Project engineering machinery. The existing CI job called `harness` is unrelated to the supplier harness a person uses. |

## Structure signals and dependencies to carry forward

These constraints and observations inform setup. A file,
an existing package and a user-visible capability can have different
boundaries. Paths below refer to the App basis, relative to
[`apps/desktop/`](../../apps/desktop/) unless indicated. The observations
supply no extra product scope.

### What the work depends on

These are inputs to check with the responsible consumer when writing
local scopes and needs. The ledger links each use to the accepted text.
The examples identify when an input matters. They neither commit its
provider nor exhaust the needs to be established at setup.

| Use and consumer | Needed input or decision | Source and limit |
| --- | --- | --- |
| **Direct work.** DEL-02-03 checks the host. DEL-04-02 and DEL-08-02 exercise the study. | A way into the work that still functions when no supplier is available. | P:293-301, 643-647. [main.tsx](../../apps/desktop/src/main.tsx) starts the Engine store. [App.tsx](../../apps/desktop/src/App.tsx) renders the standard layout inside its provider. [At this pin](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/packages/ui/src/ui/StandardLayout.tsx#L30-L55) first use precedes the side panel. A tab alone would be unreachable. There is no selected direct editor. |
| **Starting and directing agent work.** DEL-03-01 handles entry. DEL-03-02 and DEL-03-03 check the targets. DEL-03-05 needs the live witness. | The offered harness, supplier account flow, capabilities, project, thread, request and actual outcomes. | P:232-260. The App configures [the native adapter](../../apps/desktop/src-tauri/src/lib.rs). Engine owns the typed calls, generated bindings, events and supplier translation. Its [Tauri startup](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/tauri/src/lib.rs#L75-L99) requires a connection for commands. The pinned Codex app-server runs as a separate process. Supplier history may be incomplete. |
| **Developing a workflow.** DEL-01-06 checks the chosen path, DEL-03-04 the supplied text and DEL-03-06 the retained method. | The selected workflow root and project folder, method contents at use, and the person's choice to make a draft discoverable. | P:262-276. [workflows.ts](../../apps/desktop/src/workflows.ts) selects featured names. [Engine discovery](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/engine/src/workflows.rs#L12-L56) reads configured roots and `.chirality/workflows` under the project. [Preparation](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/engine/src/turns.rs#L156-L162) and [history](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/engine/src/mapping.rs#L71-L79) can establish different things. |
| **Trying a change and keeping the job alive.** DEL-04-01 compares the subject and basis. DEL-04-03 checks the destination at handoff. DEL-04-04 examines the limits of each route. | The actual subject, current authority, evidence of revision and the owning program's guarantees at the time of action. | P:178-200, 483-510. The webview uses Tauri IPC. App selects [capabilities](../../apps/desktop/src-tauri/capabilities/default.json) and [content policy](../../apps/desktop/src-tauri/tauri.conf.json). The present configuration supplies no App tools to the agent. [Preview](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/packages/ui/src/ui/RightPanel.tsx#L140-L150) renders Markdown or text. OQ-02 and OQ-03 remain open. |
| **Continuing elsewhere or teaching.** DEL-05-04 checks preservation. DEL-05-05 needs an independent use under H4. | A chosen offer, the recipient's own access, a new use and a way to observe which interactions still work. | P:397-409, 699-748. No common model, file format or runtime is specified. A recipient can learn from a demonstration even if the working control failed to travel. |
| **Following a correction or a classification.** DEL-06-02 needs the governing revision and DEL-06-03 the actual receiving result. DEL-07-01 needs permitted cases and DEL-07-02 the independent comparison. | Where available, the governing project records, their revisions, declared needs, assignments or permitted examples and actual coverage. | P:411-481. A missing record, unavailable comparison or unread case leaves a limit. The PRD assigns no common service to hold cross-project history or distribute findings. |
| **Packaging and verification.** DEL-02-01 checks source identity, DEL-02-02 the staged tree and DEL-02-04 the release candidate. | Matching external revisions, selected resources, licences, platform, build identity and the means of replaying a meaningful check. | [Desktop guide](../../apps/desktop/README.md), [build inputs](../../apps/desktop/src-tauri/build.rs), [release identity](../../apps/desktop/src-tauri/tauri.release.conf.json) and [bundle checks](../../apps/desktop/scripts/bundle-check.mjs). A frontend build alone omits the native bundle and live handoff. |

For the verification environment, DEL-01-01 needs the accepted structure
and current build inputs when assigning paths (E:36-45). DEL-01-03 needs
the actual check readers and triggers when routing a diff (E:91-109,
208-227). DEL-01-04 and DEL-01-05 need usable source reports and tests
for the changed code (E:110-119, B1). DEL-01-07 and DEL-01-08 need the
actual approved configuration to examine hosted behaviour (E:124-155,
H1). The evidence from a trial concerns only the selected material and
people who choose to participate (P:514-520, 755-773, H4).

### Current relationships that could constrain the division of work

- **One Engine pin across runtimes.** [npm](../../apps/desktop/package.json)
  and [Cargo](../../apps/desktop/src-tauri/Cargo.toml) select
  `3c044f2bf11b642311bef577eda82c4abae3b5a7`. The UI imports Engine's
  public package, the native host registers the adapter, and both depend
  on the same external contract. The [PRD cited in §3](https://github.com/sgttomas/chirality-engine/blob/0e08a6cd6b8ffda677c50d4229aad2d2f5307334/docs/PRD.md)
  describes Engine's direction. The running contract depends on the pin.
  No reverse dependency of those packages on App was found in the
  manifests. The PRD gives no internal ordering for future instruments.
- **Multiple checks of one claim.** The repository's [safety scan](../../.github/scripts/safety-scan.mjs)
  and the desktop [pin tests](../../apps/desktop/src/pin.test.ts) both
  interpret manifests and lockfiles. They have different execution
  schedules. A change of crate set can affect both. The checks address
  revision agreement. In a disposable check with npm 11.10.0, all 127
  installed UI files matched the pinned Git objects. Repacking from
  that source and regenerating the lock entry agreed with each other
  but differed from the recorded archive digest. The reason is open.
  Recheck against the chosen revision and packaging toolchain before
  treating the archive metadata as proof of the installed contents.
  We found no second implementation of a workspace operation in App.
- **Shared edits.** [#419](https://github.com/sgttomas/chirality-app/pull/419),
  [#422](https://github.com/sgttomas/chirality-app/pull/422) and
  [#435](https://github.com/sgttomas/chirality-app/pull/435) all changed
  `src-tauri/tauri.conf.json` for different resources. The release identity
  overlays the development one. These are observed overlapping edits.
  The history examined establishes no particular unresolved merge conflict.
- **Current resources.** App bundles Codex 0.171.0 and Library 3.8.0.
  The Library's [stager](../../apps/desktop/scripts/library.mjs) extracts
  into the expected root. A future move to the [3.11.0 release archive](https://github.com/sgttomas/chirality-library/releases/tag/library-v3.11.0)
  would need to account for its enclosing directory and verify the result.
  The authoring selection changes neither the pin nor the bundle.
- **Concurrent work.** At [`257944793`](https://github.com/sgttomas/chirality-app/tree/25794479331b6273ec234f4c95d60cebe7dddbdf)
  #437 changes the Engine pin to v0.5.0, replaces bundled Codex with
  managed harnesses and changes resource, permission and test inputs.
  It reports simulated authentication tests, leaving real browser use to
  a person. If that work lands, recheck the affected observations and
  coverage before using them. The App requirements survive either build.

## Development environment

Work from the consequential mistake back to the cheapest place that can
prevent it. A valid path can still name different instructions tomorrow.
An edit can be applied to the wrong current selection. A control can show
the right answer after it has stopped responding to a person's changes.
A test that compares the final picture alone could miss all three.

Use types and boundaries to remove avoidable mistakes. Check the remaining
rules mechanically where practical. Exercise the combined product through
a real caller. Leave judgment about usefulness and the adequacy of the
examination with people. Give a repeated mistake a structural remedy or
a check that fails on the original mistake.

At the basis, [classification](../../.github/scripts/classify-changes.mjs)
separates a short list of documentation paths from all other changes.
Even a decomposition CSV goes through the code route. [PR checks](../../.github/workflows/checks.yml)
include safety, and on code changes typechecking and builds. The
[nightly suite](../../.github/workflows/nightly.yml) adds product tests.
The App also requires evidence by use and independent review. These
controls remain in force.

SOW-123 through SOW-135 specify the verification work under OBJ-012.
Establish the checks before the work that relies on them. Choosing
whether to run focused checks locally, on a PR or on main depends on
what they establish and their measured cost.
Keep the controls specific to App's real build and user paths. No change
to required checks or review authority follows from this decomposition.

## Decisions carried from group 1

| Decision | Present disposition |
| --- | --- |
| D-01 · Basis | Start from the whole amended PRD. Keep the desktop requirements, intentions, comparisons and conditions at their stated strength. Use the rebuilt desktop as the starting implementation. |
| D-02 · First inquiry | Begin with ordinary material where it serves. Preserve a route for direct work even when an agent furnishes the environment. Compare a product handoff with independent further creation. |
| D-03 · Open product choices | SOW-109 through SOW-116 correspond to OQ-01 through OQ-08. The original [Engine questions referenced by App](https://github.com/sgttomas/chirality-app/blob/bad07ffdb141a3fa67c132b655d49ab59a8c3d58/docs/PRD.md#7-open-decisions) describe that basis. Apply the [transition](#transition-to-t3-code) for current decision holders. |
| D-04 · Enabling work | The owner authorized establishing the development environment. The scope and objectives are confirmed. Group 2 confirmed the contributions, boundaries and order below. Retain independent review even as automation improves. |
| D-05 · Applicability | Use the selected 3.11.0 methods for this undertaking. Keep the App's separately selected runtime inputs unchanged. Revisit affected decisions if a source changes. |

## Packages

Work follows what a person, a receiving party or the App team needs to
establish. The package in the ledger answers for the item. Other packages
may help establish it. For example, the agent team answers for the
selected method, the verification team exercises the route early and
the distribution team checks the edition that travelled.

| PackageID | Name | ScopeDescription | Boundary |
| --- | --- | --- | --- |
| PKG-01 | Engineering verification | Make consequential mistakes visible early. Own the checks, their routing and the evidence they still hold. | Product behaviour stays with its author. Changing review authority remains an owner decision. |
| PKG-02 | Mac delivery and external dependencies | Establish which product runs on the supported Mac, what it loads and how it is qualified. | Exclude contained hosting and additional platform releases. Supplier implementation stays external. |
| PKG-03 | Agent work and methods | Reach the intended agent, control the work and develop a project method by using it. | No duplicate conversation store or supplier permission layer. Direct work remains independent. |
| PKG-04 | Direct work and control of changes | Keep a person working through a change of tools, agent availability or authority. Own selection and the effects App offers. | No universal editor, inferred sharing rights or commitment to live connections. |
| PKG-05 | Composition and application kernels | Develop a relationship, its working representation and the means of making another instrument from it. | No fixed catalogue, execution service or commitment to support a successor application. |
| PKG-06 | Decisions across a project | Reopen a choice, find who can change it and follow a correction back to actual use. | No second ledger, stage tracking, staleness service or assumed duties for another project. |
| PKG-07 | Classification through experience | Reconsider a distinction, its coverage and the value and cost of extending it. | No standing classification, distribution, agent or training by default. |
| PKG-08 | Evidence from practice | Find what each person can do with and without the proposed help, including unexpected benefits and transferred burdens. | No automatic participation, scoring of ordinary work or general access to private records. |

## Deliverables

[Deliverables.csv](Deliverables.csv) gives descriptions, roles, types,
artifacts, coverage, objectives, context and phase hints.
[ScopeLedger.csv](ScopeLedger.csv) gives the reverse mapping.
[ContextBudgetQA.csv](ContextBudgetQA.csv) gives each assignment's risk
and how to bound it. Roles describe work to assign. Independent use
depends on the person's willingness to participate.

A test of existing behaviour can reveal missing work. Keep the finding
open and take it to the owner of the operation. A passing substitute
cannot close the missing outcome. Trial artifacts in PKG-05 through
PKG-08 stay outside the shipped product. A person can use and extend
them without agreeing to support a new product.

### Order of work

The numbers in PhaseHint give a feasible sequence. They are planning
hints. A later band can start when the inputs it actually needs are
ready and the treatments in Allocation permit. An unresolved outside
decision holds the affected claim. It need not delay an independent
experiment. Setup records the actual consumer needs.

- **0 and 1 · Exercise the existing product.** Account for the build
  units, provenance, staging and ordinary source rules. Run the caller
  exercise and prepare a neutral invitation. The first result a person
  can inspect is an actual workflow choice at the client. Use these
  baselines for routing, changed-line checks and mutation comparisons.
- **2 and 3 · Establish verification.** Integrate the local commands,
  exercise the hosted paths within the approved rules, and try a
  correction against the local scope. After that reconciliation and
  wiring, check the integrated controls against known bad cases.
  Establish these foundations before dependent implementation. Keep
  every PR under review. H1 governs any new required check.
- **4 and 5 · Separate two problems.** Observe the existing native
  launch on its own. In parallel try working alternatives in an
  isolated package with two callers. Use both results to distinguish
  a supplier failure from failure of the agent view or the App.
- **6 and 7 · Put a change in someone's hands.** DEL-04-02 is the
  first directly usable App experiment. It follows the agent view
  change. DEL-04-03 then exercises deliberate transfer and return.
  A first comparison on ordinary files or independent preparation of
  a project example can proceed without that exchange.
- **8 and 9 · Use the changed workspace.** After the view changes,
  exercise delegation and dispatch before checking recovery and reuse.
  Follow the decision into a project and try a rival instrument.
  The controlled handoff follows the changed instrument and route
  examinations. The open encounter uses the study build and can use a
  recorded example separately. A real agent claim waits for live evidence.
- **10 to 12 · Check what travelled.** A preserved interaction can be
  demonstrated before anyone chooses an unforeseen purpose. Examine
  the latter separately. After experience with the instruments, try
  classification and then independent comparison and simulation.
  Synthesize the available returns last. Repeat real supplier and release
  checks on the qualifying build under B2 and H3, separately from trials.

The order leaves room to learn early. The owner can use an ordinary file
before the first code change. The opt-in App interaction waits for local
verification, the native readiness check, the isolated comparison and
the agent view boundary. A live multi-harness result and an independent
second practice are later, separate questions.

### Work by package

| PackageID | Contributions in this domain |
| --- | --- |
| PKG-01 | DEL-01-01 Account for the code · DEL-01-02 Check changed source · DEL-01-03 Select checks and scrutiny · DEL-01-04 Exercise changed product lines · DEL-01-05 Challenge the tests · DEL-01-06 Trace one real workflow choice · DEL-01-07 Run the checks where they count · DEL-01-08 Check the verification system itself · DEL-01-09 Keep a change answerable to its scope |
| PKG-02 | DEL-02-01 Identify the paired Engine consumers · DEL-02-02 Verify what enters the bundle · DEL-02-03 Observe native launch without a supplier · DEL-02-04 Qualify the actual Mac build |
| PKG-03 | DEL-03-01 Enter agent work deliberately · DEL-03-02 Direct and recover the intended turn · DEL-03-03 Identify delegated work · DEL-03-04 Carry the selected workflow · DEL-03-05 Witness first use and return · DEL-03-06 Develop a project method |
| PKG-04 | DEL-04-01 Try a change on a separate copy · DEL-04-02 Keep direct work usable · DEL-04-03 Invite a contribution without moving the target · DEL-04-04 Examine the limits of a live request |
| PKG-05 | DEL-05-01 Work on a relationship · DEL-05-02 Translate without losing the act · DEL-05-03 Develop the means of trying · DEL-05-04 Preserve a chosen interaction · DEL-05-05 Let the recipient originate the next use |
| PKG-06 | DEL-06-01 Reopen the terms of a decision · DEL-06-02 Trace the basis and the return · DEL-06-03 Verify where a correction stopped |
| PKG-07 | DEL-07-01 Develop a distinction by example · DEL-07-02 Compare with a fresh query · DEL-07-03 Rehearse a continuing use |
| PKG-08 | DEL-08-01 Arrange independent first encounters · DEL-08-02 Observe direct discovery · DEL-08-03 Establish what App contributed |

## Product Structure

Use the full form. The desktop crosses native, webview, process and
repository boundaries. Independent work can change the same surface.
Rows are in dependency order. Existing and external parts describe the
basis. Group 2 confirmed the division, stewardship, target and consequence
flags. A row marked `accepted` describes an agreed part or contract yet to
be built. A row marked `exists` identifies an existing boundary, without
claiming that every condition has been verified.

Paths are relative to [apps/desktop](../../apps/desktop/). External owners
answer for their implementations. Stewardship there concerns which version
App takes, its assumptions and how it changes. An edge is a dependence on
a contract, including one needed at runtime. A callback or a response
does not reverse it.

| ModuleID | Name | Responsibility | Hides | StewardPackageID | DependsOn | Runtime | Standing | HighConsequence | Locations | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| MOD-01 | Supplier session | Run the selected Codex app-server and retain supplier history. | Supplier protocol implementation and account handling. | PKG-02 | none | Child process | external | yes | External · codex.json | Codex 0.171.0 on Apple silicon. |
| MOD-02 | Supplied methods | Publish the selected Library edition and its methods. | Method content, roles, tools and catalogue maintenance. | PKG-02 | none | Resource files and separately invoked tools | external | yes | External · library.json | 3.8.0 in the desktop. Authoring uses 3.11.0. |
| MOD-03 | Desktop runtime | Provide the window, webview, IPC, resources and system integration. | Tauri, WebKit and native plugin implementations. | PKG-02 | none | macOS and webview | external | yes | External · Tauri and plugins | Versions from the paired dependency locks. |
| MOD-04 | Engine | Mediate agent work and supply the adapter and composable interface. | Process protocol, event reconciliation, thread routing and client bindings. | PKG-02 | MOD-01, MOD-02, MOD-03 | Native and webview | external | yes | External · Engine pin | One versioned public boundary. Reads methods by convention, without a Library build dependency. |
| MOD-05 | Working alternatives | Keep the original, a proposal and the current working copy distinguishable as a person changes their mind. | Which change still concerns the indicated subject and what survives refusal or interruption. | PKG-04 | none | In-memory TypeScript | accepted | yes | Target · work/ excluding tests | Private local package. No runtime dependencies or direct I/O. |
| MOD-06 | Desktop workspace | Compose direct work with the optional agent view. | Layout, attention, the choice of what to show or offer and the lifetime of views. | PKG-04 | MOD-02, MOD-03, MOD-04, MOD-05 | React in webview | exists | yes | Desktop web entry at ./ including index.html and src/ only, excluding tests | Current agent entry exists. The dependency on MOD-05 begins with the experiment. |
| MOD-07 | Native host | Start and stop the desktop under its actual application identity and allowed operations. | Platform paths, configuration, registered plugins and bootstrap of the selected build. | PKG-02 | MOD-01, MOD-02, MOD-03, MOD-04, MOD-06 | Rust on macOS | exists | yes | src-tauri/src/, src-tauri/icons/ and licenses/ | Tauri packages the compiled frontend. IPC names and types come from MOD-04. |

### Why these boundaries

- **One Engine revision.** MOD-04 supplies one versioned family across
  the adapter and UI. MOD-06 imports it and, in the study, MOD-05.
  Its MOD-02 edge is the convention linking featured names to supplied
  methods. Its MOD-03 edge is the webview runtime reached through the
  Engine client. Check the latter two conventions at integration. Neither is a direct
  npm import by the desktop. React and its DOM renderer are locked dependencies of
  the existing UI build. App has no separate framework API.
- **One decision about the work.** MOD-05 owns the comparison and
  refusal rules, including when an earlier selection is no longer
  applicable. It returns a checked offer or a reason to pause. An agent
  exchange requires a chosen destination. Direct work alone needs none.
  Never treat the current focus as consent. MOD-06 provides observations,
  displays the result and takes the person's decision. It does not
  perform the same check again. Other callers use the same rule.
- **One native boundary.** MOD-07 packages the result of MOD-06 and
  chooses which native operations are admitted. MOD-03 supplies the
  platform APIs. MOD-04 owns the commands and any supplier retry
  mechanism. No private Rust API is needed from the webview. PKG-04 owns
  the meaning and reach of App operations. Adding an App tool or a new
  native command would also change MOD-07 under PKG-02 stewardship and
  require new allocation and the applicable OQ-02 and OQ-03 decisions.
- **Separate construction from permission to ship.** Use an explicitly
  selected experimental frontend build. The ordinary build excludes the
  study entry, trial controls and trial package code. Check emitted modules,
  including lazy chunks, then the actual release input. A hidden button
  would be insufficient. The trial uses manually supplied material in
  memory. To use a saved copy a person brings selected content themselves.
  There is no new filesystem grant, automatic message, persistent scratchpad
  or executable import. Qualifying a product with no direct instruments
  records that absence. It cannot establish that a study surface is ready
  for distribution.
- **One-way order.** Use a private local package under `work/` with a
  narrow export and no runtime dependencies. Check the compiled file set
  and build the package in isolation without parent dependencies or
  ambient browser or Node types. A separate tsconfig inside the desktop
  alone still allows imports from installed parent packages. The check
  uses the compiler and package metadata. It needs no custom source parser.
  There is no known departure from this dependency order.

**Ownership at setup.** The desktop package root owns its HTML entry and
`src/` under MOD-06, with `work/` reserved for MOD-05. Count inline Rust
tests with their containing source. Exclude dedicated test files
(`*.test.ts`, `*.test.tsx`, `test-setup.ts`), fixtures, scripts,
manifests, locks, build configuration and `build.rs`, native capabilities,
generated permissions, CI, project records and other non-shipped inputs
explicitly from product code. Route them with what they affect.
The native source, shipped icons and notices belong to MOD-07.
Count staged and generated resources through their manifests without
treating downloads as tracked code. Keep planned roots out of live counts
until introduced. The first live count must include their actual files.

**One implementation.** DEL-02-01 replaces duplicate pin parsing in the
safety scan and desktop tests in the same change. Compare decisions on
identical valid and mismatched inputs before removing the old reading.
Keep independent checks of Git and installed contents. A recorded
fixture, a simulation or a frozen handoff is comparison evidence.
None may become a second production path.

For the first review period all seven module roots are marked consequential.
These flags intentionally refer every product change for review. They add
no permission to skip review. Exercise the ordinary-root contrast on
fixtures. Before any narrowing, map affected interfaces mechanically and
test the proposed live configuration again.

## Interface Register

Each row has one provider and one defining authority. App paths are
relative to `apps/desktop/` unless noted. “Engine pin” means
[`3c044f2bf`](https://github.com/sgttomas/chirality-engine/tree/3c044f2bf11b642311bef577eda82c4abae3b5a7).
Associated paths identify changes to examine with the contract. The
external workflows, supplier data and application exports remain under
their own rules. The experiments consume ordinary files. They publish
no new App storage format. The UI package owns local settings and theme
storage behind its public functions (IF-10). App does not independently
read its keys or the supplier's private files. No receiver gains rights by holding a copy.

| InterfaceID | ProviderModuleID | Kind | Offers | MustHold | DefinedBy | ChangeRule | Standing | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| IF-01 | MOD-01 | command line | Codex executable and version | Use the selected target, package entry and verified team. Tests use a scratch home. | OpenAI rust-v0.171.0 macOS arm64 package | in step | exists | Routed with: codex.json, scripts/codex.mjs, src-tauri/build.rs, scripts/bundle-check.mjs, licenses/codex/ |
| IF-02 | MOD-01 | process | Codex app-server over standard streams | The configured supplier interprets turns, access settings and requests. Engine handles the wire protocol. | OpenAI rust-v0.171.0 app-server protocol | in step | exists | Paired with Engine. Do not extend supplier authority. |
| IF-03 | MOD-01 | process | Supplier sign-in and resumed conversation history | Credentials and history stay supplier-owned. Missing streamed text may remain missing. | OpenAI Codex 0.171.0 | in step | exists | Access through Engine only. No App reader of the private layout. |
| IF-04 | MOD-02 | cross-repository | Bundled Library tree and licence | One selected edition, whole, with executable bits, names and required resources preserved. | Library 3.8.0 release definition | in step | exists | Routed with: library.json, src/workflows.ts, scripts/library.mjs, src-tauri/build.rs, src-tauri/tauri.conf.json, scripts/bundle-check.mjs |
| IF-05 | MOD-02 | command line | Queries over project records when invoked by practitioners | Use the selected tool revision on the stated project basis. Unknown or failed reads confer no assurance. | Library 3.8.0 tools/deliverables/README.md | in step | exists | Outside the running UI. Rehearsals name the edition actually invoked. |
| IF-06 | MOD-03 | process | Native window and webview bridge | Only registered commands and allowed webview resources are available. Distinguish the browser test transport. | Tauri 2.12.7 runtime API | in step | exists | Routed with: src-tauri/Cargo.lock, src-tauri/tauri.conf.json |
| IF-07 | MOD-03 | process | Dialog, notification and opener plugin APIs | Expose only the operations the host enables. Return refusal to the caller. | Tauri 2.12.7 plugin ACL specification | in step | exists | Dialog 2.8.4, notification 2.8.1, opener 2.7.3. Routed with: src-tauri/Cargo.lock, package-lock.json and plugin registration. |
| IF-08 | MOD-04 | cross-repository | Rust adapter, configuration and lifecycle | Use one Engine revision. Configure state roots per application identity. Only explicitly supplied App operations can be admitted. | Engine pin crates/tauri/src/lib.rs | in step | exists | Routed with: src-tauri/Cargo.toml, src-tauri/Cargo.lock, package.json, package-lock.json, src-tauri/src/ |
| IF-09 | MOD-04 | process | Typed commands, events, marks and answers | Command names, bindings, request identities and event sequence agree across the bridge. Check effects after a gap. | Engine pin crates/engine/src/api.rs | in step | exists | Routed with: Engine pins, adapter command list, generated UI bindings and App integration tests. |
| IF-10 | MOD-04 | cross-repository | UI exports, Tauri client, testing entry, styles and fonts | Use public exports at the same pin, ship the font licence and keep replay separate from real traffic. | Engine pin packages/ui/package.json | in step | exists | Routed with: package.json, package-lock.json, scripts/bundle-check.mjs, src-tauri/tauri.conf.json |
| IF-11 | MOD-04 | extension point | Standard layout, panel and item views | Installation of a view adds no authority. First use can precede any panel. | Engine pin packages/ui/src/ui/StandardLayout.tsx | in step | exists | Existing extension. No proposed additions rely on a new registration scheme. |
| IF-12 | MOD-04 | stored format | Project and configured workflow roots with WORKFLOW.md | Read the selected source and path in its project. A new read may differ. History by path cannot certify the earlier instructions. | Engine pin crates/engine/src/workflows.rs | in step | exists | Routed with: src/workflows.ts, src-tauri/src/lib.rs and integration tests. |
| IF-13 | MOD-04 | cross-repository | Projects, thread reads and current selection through the public client | Read through snapshots, events and the client. Never infer an earlier result from a fresh read or read private state by location. | Engine pin packages/ui/src/engine/client.ts | in step | exists | Routed with: src/main.tsx and the paired Engine pins. Private storage stays inside Engine. |
| IF-14 | MOD-05 | in-process | Offer, compare, decline or keep a separate alternative | Bind indicated subject and basis, intended use, explicit versus inferred origin, source limits, copy versus live status and optional project/thread destination. A changed or ambiguous target needs a fresh choice. Keep intervening edits. Distinguish refused, applied and unknown effects. | DEL-04-01 | free | accepted | No authority to disclose or write follows. No external write is implemented. Exercise an item and a pair. |
| IF-15 | MOD-06 | in-process | Agent view lifetime and active project and thread | Expose current identity or absence to the caller, independently of the destination it chose. Hiding cannot signal Stop, cancellation, acceptance or loss of direct work. | DEL-03-01 | free | accepted | The direct interaction need not wait for supplier availability. |
| IF-16 | MOD-06 | process | Compiled webview entry and local assets | Use only local assets and admitted connections. Include study controls only on explicit opt-in. Production output must exclude study code and entry paths. | index.html | in step | exists | Routed with: src/main.tsx, vite.config.ts, src-tauri/tauri.conf.json |
| IF-17 | MOD-06 | in-process | User-mediated selection and return for a saved copy | Present only the part chosen through IF-14, with its limits and IF-15 destination. Present uncertainty and refusal from IF-14 unchanged. No independent targeting rule in the view. | DEL-04-03 | free | accepted | Manual copying only. No file access, live endpoint or implicit dispatch. |
| IF-18 | MOD-07 | command line | Native entry, resource roots and environment overrides | Select the edition and harness roots, keeping application data directories distinct by build identity. No agent signs in. | src-tauri/src/lib.rs | in step | exists | Routed with: src-tauri/build.rs, library.json, codex.json and desktop guide. |
| IF-19 | MOD-07 | process | Host admission and shutdown | Register only the chosen adapter and plugins. Use IF-22 for host grants. No added App tools or custom commands. Distinguish connection failure from host failure. | src-tauri/src/lib.rs | in step | exists | Routed with: src-tauri/capabilities/default.json, src-tauri/tauri.conf.json and dependency pins. Failure behaviour needs examination. |
| IF-20 | MOD-07 | stored format | Installed resource layout, icons and notices | The bundle carries the intended edition, verified supplier resources and licences. Match identity and Apple silicon target to the build. | src-tauri/tauri.conf.json | in step | exists | Routed with: library.json, codex.json, src-tauri/build.rs, scripts/, licenses/, src-tauri/icons/ and THIRD_PARTY_NOTICES.md at repository root. |
| IF-21 | MOD-07 | stored format | Release identity overlay | Keep release identity distinct from development. Reject an experimental bundle even if its name and version look right. | src-tauri/tauri.release.conf.json | in step | exists | Routed with: src-tauri/tauri.conf.json, package.json, src-tauri/Cargo.toml and identity tests. |
| IF-22 | MOD-07 | process | Application grants to the main window | Apply the App capability allowlist independently of what the plugins support. A new host operation requires owner review. | src-tauri/capabilities/default.json | in step | exists | Routed with: src-tauri/src/lib.rs, src-tauri/tauri.conf.json and generated permission inputs if present. |

## Allocation

Only a change to product code or the definition of a product interface
is a landing. A check, a question for another owner and a disposable
caller can depend on a module without writing to it. `none` means the
work stays outside product code. Changes to the controls on those inputs
remain consequential.

| DeliverableID | Product changes | Where the work goes |
| --- | --- | --- |
| DEL-01-01 | none | Ownership and edge checker with mixed-tree fixtures |
| DEL-01-02 | none | Changed-source checker and language fixtures |
| DEL-01-03 | none | Local change router, step checker and route fixtures |
| DEL-01-04 | none | Coverage comparison, path fixtures and local command |
| DEL-01-05 | none | Focused mutation command, fixtures and timing comparison |
| DEL-01-06 | none | Headless caller, recorded-data adapter and result capture |
| DEL-01-07 | none | CI wiring, main-health rehearsal and operating instructions |
| DEL-01-08 | none | Gate regression cases and runner over the real configuration |
| DEL-01-09 | none | Entry guidance and a worked reconciliation with a regression check |
| DEL-02-01 | none | Shared pin reader, independent sample checks and dependency comparison |
| DEL-02-02 | none | Resource fixtures, staging comparisons and recovery tests |
| DEL-02-03 | none | Native readiness witness, configuration checks and failure cases |
| DEL-02-04 | none | Release comparison and witnessed control exercises |
| DEL-03-01 | defines MOD-06 (IF-15), changes MOD-06 | Agent view lifecycle and recorded startup tests |
| DEL-03-02 | none | Recorded turn, file and relaunch comparisons |
| DEL-03-03 | none | Recorded assignment and subagent comparisons |
| DEL-03-04 | none | Picker exercise, local supplier stand-in and history comparison |
| DEL-03-05 | none | Per-harness observation at a specific build with private evidence kept local |
| DEL-03-06 | none | Worked project method, disposable folder and discovery regression |
| DEL-04-01 | defines MOD-05 (IF-14), adds MOD-05 | Dependency-free local package, typed comparison operations and two caller tests |
| DEL-04-02 | changes MOD-06 | Development-only direct interaction, component and startup exercises |
| DEL-04-03 | defines MOD-06 (IF-17), changes MOD-06 | Local selection and comparison controls with recorded replies |
| DEL-04-04 | none | Two simulated routes, refusal cases and a decision brief for OQ-02 and OQ-03 |
| DEL-05-01 | none | Editable example, independent rule and contradictory cases |
| DEL-05-02 | none | Method, ordinary calculation and next-use comparison |
| DEL-05-03 | none | Separable control, method, rival and recovery example |
| DEL-05-04 | none | Working example, dependency account, static control case and reduced exercise |
| DEL-05-05 | none | Consent-bounded trial, selected example and observations of further use |
| DEL-06-01 | none | Contrasting groupings, evidence and consequences |
| DEL-06-02 | none | Small project fixture, query examples and a trace of decisions |
| DEL-06-03 | none | Before and after project material with a delayed receiving update |
| DEL-07-01 | none | Editable ordered cases, corrections and coverage comparisons |
| DEL-07-02 | none | Independent comparison, miss sample and time spent on false leads |
| DEL-07-03 | none | Synthetic arrival sequence, restricted examples and stop case |
| DEL-08-01 | none | Neutral invitation, comparison plan and synthetic controls |
| DEL-08-02 | none | First-use observations with any unsupported step explicit |
| DEL-08-03 | none | Decision brief with comparisons, limits, burdens and referrals |

### Contention and work outside the product

MOD-06 is the only contended module. Three deliverables from two packages
change the same entry and interaction. PKG-04 stewards the result and
examines the agent team's change against IF-15. Keep the existing client
route usable at each step.

- MOD-06 order: DEL-03-01 > DEL-04-02 > DEL-04-03.

A declared sequence supplies a need to record between adjoining
deliverables at setup. The following shared inputs require coordination.

- **Authored checks.** DEL-02-01 owns the revision comparison. Its
  fixtures are separate from the staging examples in DEL-02-02.
  Pin and check wiring order: DEL-02-01 > DEL-01-03 > DEL-01-07.
- **Hosted configuration.** One integrator edits the workflows after
  the individual commands work. DEL-01-08 exercises the actual wiring.
  CI order: DEL-01-07 > DEL-01-08.
- **Build and dependency inputs.** Serialize any coverage and mutation
  dependencies with the new compilation root.
  Manifest order: DEL-01-04 > DEL-01-05 > DEL-04-01.
  Frontend build order: DEL-04-01 > DEL-03-01 > DEL-04-02 > DEL-04-03.
- **Generated inputs.** Regenerate locks from integrated manifests with
  their own tools. Recheck HTTPS, sources and content. Never hand-merge
  generated files. Engine supplies bindings. If #437 lands, route
  `src-tauri/permissions/` with IF-19 and IF-22 and compare
  `engine.toml` to the pinned generator output, capability reference
  and both command lists.
- **Captured data.** Keep the supplier recordings at the pin. The
  current UI exports twelve recordings, including assignment, subagent,
  interruption and workflow cases. Decline, expiry, restart and subagent
  Stop lack their own complete recordings here. Use explicitly labelled
  variations of Engine data to check client behaviour or seek new exports
  from Engine for supplier claims. Replacing a recording reopens affected
  comparisons. Keep other fixtures in their own files.
- **Project entry.** DEL-01-09 owns entry guidance on reconciliation.
  DEL-01-07 owns CI operating notes. DEL-02-04 owns qualification evidence.
  If one guide has to carry more than one change, integrate the operating
  notes first, then reconcile entry, then place qualification results.

### Checks carried across changes

1. When DEL-04-01 introduces `work/`, promote the root and defining
   interface path into the live map in the same PR. Repeat DEL-01-01,
   DEL-01-02, DEL-01-03, DEL-01-04, DEL-01-05 and DEL-01-08 with a
   real file in that root. Require ownership, coverage, mutation and
   routing controls to see it. Rebuild production and check exclusion.
   If existing gates need prior repair, land the transitional check
   first, exercising both layouts without reducing coverage.
2. On every MOD-06 change the App integrator repeats DEL-01-06,
   DEL-02-03 and the existing App checks. Repeat the direct cases once
   available, and compare both builds. After the last planned change,
   establish the new results for DEL-03-02, DEL-03-03 and DEL-03-04.
   Repeat them on any subsequent relevant change. Repeat the witnessed
   DEL-03-05 result on the actual qualifying build before DEL-02-04
   can rely on it. A new pin, bootstrap or identity reopens those results.
3. A change in MOD-05 repeats both caller examples and all existing
   direct and handoff comparisons that depend on it. Recheck native
   reach, resource layout, CI paths and installed effects on the
   integrated revision after any external input changes. Follow the
   existing landing rules for overlapping high-consequence work.

### Taking a different Engine revision

The current build offers a single bundled Codex with model, reasoning and
access settings. It has no managed installer or per-thread harness field.
A single available option cannot demonstrate choosing between harnesses.
Keep the current evidence for the paths it actually exercises. There is
no pin change in this decomposition.

If the owner takes #437 or another suitable revision, first reconcile
the actual host rules, resources, bindings, tests, workflow roots, locks
and build order against that change. Recheck MOD-01, MOD-04, MOD-06 and
MOD-07, update the affected contracts under the applicable authority, and
repeat the pin, staging, routing, startup, client and release comparisons
before relying on the new result. Do not test for a removed bundled
supplier as if it still shipped. Keep the previous path supported until
its replacement is qualified or an interruption is expressly accepted.
Without a capable approved build, the relevant desktop claims remain
open under B2. No fresh supplier implementation belongs to App.

## Examination and Integrated Path

### The route the person can exercise

**DEL-01-06 carries the initial thin end-to-end path.** Open the existing
App over the public Engine client with a recorded project. Observe a
featured Library choice and a project method before typing. Find two
methods with the same name. Inspect one without sending, select it and
send once. Observe the chosen project and path at the transport. Seeing a
name alone or always choosing the first row would fail. This route
starts at the actual UI and ends at an observed client request.
DEL-03-04 checks the next boundary separately. The supplier's real
first reply belongs to DEL-03-05.

**DEL-04-03 carries the extended path.** Start directly, vary the
relationship between two accounts, invite an agent with an explicit
selection and inspect the reply beside the current work. Change the
original before declining the proposal. Check that the newer edit and
the intended conversation survive. Continue without the agent.

**DEL-05-04 and then DEL-05-05 carry the comparison beyond App.**
First exercise a preserved control on a new case. Only then compare the
result with what another person could originate from part of the work.
A return to the original job can disclose an error in the test itself.

The path describes use. The work order above follows what each check
needs. There is **no coupled core**. The caller can be exercised with
the current App, the working-copy decision has two independent examples,
the native boundary can fail without an agent reply and a recorded
exchange can exercise the view without a live supplier. A later failed
comparison reopens the affected work.

### Deliverable checks

“Yes” means a useful examination can run repeatedly on local material.
It cannot qualify a different deployment or an unobserved act. “No”
names the cost or dependency carried below. The integration owner
carries the affected checks forward whenever a later change can alter
an earlier result.

| DeliverableID | Expected examination and observation | Cheap to repeat |
| --- | --- | --- |
| DEL-01-01 | From a complete checkout classify every path once. Reject an orphan, a duplicate, a backwards edge and a partial move with omitted files. Exercise a synthetic future root and a forbidden external import. Keep absent proposals out of the live count. | Yes |
| DEL-01-02 | Exercise permitted annotations and literal examples. Reject bare deferrals, unreasoned suppressions, disabled code and review narration. Flag any added suppression or exception for review. | Yes |
| DEL-01-03 | Try a document read by code, a moved input and each review class. Require the affected checks and the right reason. Remove a step justification and require rejection. Uncertain input takes full checks and review. | Yes |
| DEL-01-04 | With an executed and an untouched changed line in each language, report the exact miss. Reject a stale or missing report, an unmapped source or silently empty selection. Probe the actual installed provider before relying on it. | Yes |
| DEL-01-05 | Use a known caught change and a surviving change in each language. Remove or restore the decisive assertion and observe a different verdict. Report skipped or unsupported changes explicitly. Include an empty startup and a missing featured list. | No · H1 |
| DEL-01-06 | Fail on a missing startup call in browser mode. Check featured and project choices before typing. Read without sending, pick the project method and verify one send with the intended project and path. Change only the chosen source and require a different path. Keep any simulated step explicit. | Yes |
| DEL-01-07 | Rehearse each route, a failed main and a repair on local fixtures. Check actual approved hosted jobs at a commit. Require review of every PR. Distinguish regressions from interruptions and recover missed evidence before lifting holds. | No · H1 |
| DEL-01-08 | Pass clean controls. Detect a boundary breach, missing coverage, broken user path or binding, hygiene and warrant errors, an ineffective test and each routing trigger. Disable one control at a time. Verify the intended rejection disappears. Exercise ordinary versus consequential roots on fixtures while every live root remains flagged. | No · H1 |
| DEL-01-09 | In a fresh reading follow a changed path and declared consumer, find the missing dependency by examination, distinguish query failure from no match and verify the corrected scope and test together. | Yes |
| DEL-02-01 | Perturb each input separately, including a second conflicting entry. Check both callers, installed files against Git, and the paired command names. Report any unexplained archive mismatch separately. | Yes |
| DEL-02-02 | Compare a known good and a modified tree, wrong architecture and incomplete staging. Verify the previous good edition remains usable. Compare resource destinations with both build identities. | Yes |
| DEL-02-03 | In separate isolated launches compare a missing and an available supplier. Observe native window readiness, connection outcome and shutdown. An empty entry must fail. At this point a visible agent error is admissible. Repeat on the integrated direct build. | No · H2 |
| DEL-02-04 | Run the staged build and bundle check on Apple silicon. Check identity, licences, resources, experiment exclusion and each harness under B2 and H3. Inventory shipped direct instruments. If empty, report no applicable surface. Exercise each actual one without setup. | No · H3 |
| DEL-03-01 | Exercise first use, cancellation, retry, expiry and failure with recorded and labelled simulated states. Check active versus chosen project and thread during a switch, a missing destination, one store per session and preservation of an adjacent control. A live handoff is a separate examination. | Yes |
| DEL-03-02 | Check Codex settings, attachment, mention, fork, answer, refusal, Stop and return after a gap. Compare target and file effects independently. Exercise choice across harnesses on an eligible build under B2. | Yes |
| DEL-03-03 | Distinguish the assigner and sender from a subagent parent. Open and follow each, trace one approval and verify Stop reaches the intended work only. Retain limits on unsupported acts. | Yes |
| DEL-03-04 | Repeat DEL-01-06 and change the selected file between preview and send. Inspect the instructions at a local stand-in and the path in history. Remove the file and retain its namesake. Check no silent substitution. | Yes |
| DEL-03-05 | Witness installation when needed, cancellation, retry, project addition, first reply, expiry and renewal. Create threads with different harnesses and settings, then relaunch and verify associations. Keep missing cases open under B2. | No · H3 |
| DEL-03-06 | Show a correction, inspect a variation, decline it, then retain a chosen version. Confirm the draft stayed out, a new thread finds the accepted method and the supplied edition is unchanged. Use recorded turns for the routine check. | Yes |
| DEL-04-01 | Exercise IF-14 on one item and an ordered pair. Change the subject, basis, destination and provenance separately. Reject retargeting and preserve intervening work. Exercise the new package in isolation and repeat the activation checks in Allocation. | Yes |
| DEL-04-02 | In the study build, enter two accounts by hand. Rearrange, vary and recover a view without Engine UI startup. Cancel agent setup. Check continued editing, no implicit turn or preference, and exclusion from production. | Yes |
| DEL-04-03 | Change both filter and thread. Use IF-14 and IF-15 to expose a mismatch. Inspect the selected material, decline the reply after an edit and try a missing destination. Repeat direct use, restart and release exclusion. | Yes |
| DEL-04-04 | Exercise a closed source, wrong caller, revoked access, concurrent edit and lost reply. Separate inspection from execution and unresolved effects from refusal. Where no atomic check exists, require copy or proposal only. Compare replacement against the same cases. | Yes |
| DEL-05-01 | Use the direct comparison and ordinary files. Withdraw just one relation, preserve both source accounts and trace the changed choice. Contrast changed terms, a newly discovered limit and missing evidence. | Yes |
| DEL-05-02 | Translate a workflow into a working calculation and vary it. Verify instance and rule changes diverge on the next case. In a paired review test what each reader could see before answering. | Yes |
| DEL-05-03 | Keep the instructions fixed while replacing an operation. Change an input that should matter. Try refusal, a faulty rival and recovery with edits intact. Return an authorized revision on a copy and verify which rule now runs. | Yes |
| DEL-05-04 | Replay the demonstrated action on new material without the original agent or chat. The flattened copy must expose its loss. Withhold different parts for recipient and learner and inspect actual reach. Leave general support open. | Yes |
| DEL-05-05 | Let the next person preserve disagreement, depart freely or expose a limitation. Where an exercise emerges try it with a fresh learner, inspect onward access and try the return in the first job. Record separately what remained untested. | No · H4 |
| DEL-06-01 | Reopen an excluded alternative under a different criterion. Remove the assumed helper and examine who can still act. Keep recorded acts distinct from conjecture and leave silence unresolved. | Yes |
| DEL-06-02 | From an output find the scope, need, code and assigning thread. From a changed purpose find uses, an omission and the owner choice. A query failure cannot count as absence. Compare with the same records available directly. | Yes |
| DEL-06-03 | In the example identify authority to pause or revise, preserve a standing commitment during a proposal and show the correction reaching the calculation only after the receiving change. | Yes |
| DEL-07-01 | Reverse a pair and correct one case without revising the distinction. Compare a second variant and inspect examined, undecided, missed and unread cases, revision gaps and access to originals. Saving leaves sources intact and starts no training or sharing. | Yes |
| DEL-07-02 | Compare what each participant found and missed and the burden of investigating false leads. Trace one disputed finding back to an allowed source and try another grouping. | No · H4 |
| DEL-07-03 | Keeping a correction alone starts nothing. In a separately invoked simulation withhold a source, contest and correct a finding, then stop before the next arrival. Inspect both the shared finding and the classifier. | Yes |
| DEL-08-01 | Have a fresh reader identify what a participant can decline and what cannot be learned by replay. Check equal evidence, time, authority and agent availability. Remove one condition and require the comparison claim to narrow. | Yes |
| DEL-08-02 | Use the study build. Observe an open encounter separately from a replay with a recorded suggestion or an ordinary file. Distinguish free departure from inability to proceed. A live agent claim needs its own witness. | No · H4 |
| DEL-08-03 | Follow a consequential change into the owning program. Challenge one positive claim with an ordinary route, an unexercised step and a displaced burden. Distinguish the person’s gain, the arrangement and the contribution of App. | Yes |

### Objective checks

| ObjectiveID | Carrier | What would establish the outcome |
| --- | --- | --- |
| OBJ-001 | DEL-03-05 | Take each offered harness alone through the real first reply and cancellation, return after expiry, and carry the evidence to candidate qualification. |
| OBJ-002 | DEL-03-05 | Combine DEL-03-02 and DEL-03-03 with the actual harness and restart comparison. Keep unexercised choices open under B2. |
| OBJ-003 | DEL-03-06 | Repeat the same-name and same-path exchange from DEL-03-04 around acceptance and refusal. Inspect the fresh thread and the unchanged supplied edition. |
| OBJ-004 | DEL-08-02 | Use DEL-04-02 and DEL-04-03. Compare starting alone, continuing through abandoned setup and discarding without a required record. Distinguish replay from an actual agent. |
| OBJ-005 | DEL-05-02 | Reuse the relationship from DEL-05-01 after a hidden premise changes. Translate it and exercise the second use for the distinction at risk. |
| OBJ-006 | DEL-06-03 | Follow a corrected assumption in both directions. Demonstrate a discrepancy between the governing record and the action before resolving it. |
| OBJ-007 | DEL-05-05 | Judge a preserved interaction on new material from DEL-05-04 separately from an unbriefed purpose, a changed means and any further teaching encounter. |
| OBJ-008 | DEL-07-02 | Compare the classification with an independent query, including unknown coverage and a miss by both. This conclusion covers the fixed collection only. |
| OBJ-009 | DEL-05-04 | Change subject, authority and revision independently. Compare the copy paths in DEL-04-03, simulated limits in DEL-04-04 and onward access in the handoff separately. |
| OBJ-010 | DEL-08-03 | Use the completed returns, including DEL-07-02 and DEL-07-03 where available. Challenge an apparent benefit with comparable means and the burden on another party. Keep negative results visible. |
| OBJ-011 | DEL-02-04 | Match the intended build and its staged bytes, check the supplier path and exercise the controls shipped on the supported Mac. |
| OBJ-012 | DEL-01-08 | Demonstrate clean and deliberately incorrect changes on the integrated checks and verify the reconciliation exercise in DEL-01-09 before opening dependent work. |

## What the work relies on

Tried at the named App basis on Apple silicon, using isolated working
copies and a scratch home. These observations select the comparisons
above. They do not qualify future controls.

| Boundary | Observed | Unresolved and consequence |
| --- | --- | --- |
| Engine and desktop | The 19 pinned command names agree on both sides. Engine's recorded workflow data, a synthetic same-name method and a recorded-state variant exercised the actual App picker. Reading sent nothing. Sending carried the selected path. | This alone cannot establish which text later ran. Check a changed file at dispatch separately. #437 would change the pair in use. |
| First launch | The standard panel was unreachable at first use. With Tauri 2.12.7 in mock mode the pinned native adapter reported the missing supplier. The mock window still responded after refusal and could be closed. An isolated direct control beside the App root remained usable across setup and simulated connection failure. The pinned [adapter](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/tauri/src/lib.rs#L125-L136) starts connection independently. | A missing supplier in a packaged host, OS shutdown and a full browser exchange remain unverified. Direct use does not promise that no supplier process starts. See H2 and H3. |
| Compilation | TypeScript 7.0.2 accepted a separate pure project and rejected an import of a sibling UI source with TS6059 and TS6307. Cargo 1.100.1 reported the native package through metadata. | A nested private package still imported React through its parent. A clean isolated compile rejected that import. Check the resolved file set again when the real unit is present. |
| Study and release | On Vite 8.3.8 a local package and trial entry appeared only in the opt-in build. The production chunks contained neither study module nor the marker. | This was a disposable build comparison. Check the actual application bundle again under IF-16 and IF-21. |
| Coverage and test sensitivity | In a disposable copy with Vitest and its V8 provider 5.1.1, 34 existing tests passed but no statement in the frontend entry ran. A separate scripted-browser check using the entry passed, then failed when boot was omitted. Removing the layout failed existing tests. Removing featured names passed them and failed the added picker probe. | An isolated package install could not resolve its dependency on ast-v8-to-istanbul. An existing matching provider supplied the probe. Verify the pinned, clean CI install, the mapping of unimported files and changed-line cost before enabling checks. |
| Rust | Local LLVM coverage produced source lines for the Rust build and library. Cargo Mutants 27.1.0 applied three changes at two selected lines in an isolated copy. Both Library selection changes were caught. Replacing native startup with an empty body passed the two current Rust tests. | Include a native readiness observation that would fail on the empty entry. The run took about two minutes. The test of installed controls is still open. Full changed-work cost on a hosted Mac is open under H1. |
| Distribution | On the current pin the installed UI matched all 127 expected Git files. Repacking with npm 11.10.0 and regenerating the entry independently gave the same digest, different from the recorded one. | Check the archive and toolchain separately from file identity before relying on it. Do not carry that conclusion to a new pin. See B1. |
| File ownership | A trial of the root rules accounted for all 48 files at the basis. It first missed the generated permission file on #437. Including generated permission inputs accounted for all 45 files there. The file matches the proposed pin and its 27 UI commands. | Re-examine IF-01 through IF-03, IF-07 through IF-13 and the host contracts on adoption. The candidate changes the shipped supplier, command set and lifecycle. |
| Project queries | On the same synthetic Git project, Library 3.8.0 and 3.11.0 returned identical declared relationships. An undeclared use was absent. Both marked a removed source unknown and rejected a malformed need. | Query output alone cannot show actual reliance. Recheck against the decision and the receiving use. |
| Ordinary files and outside owners | On saved examples a working and a frozen control agreed until the requested day changed. In a local browser test two onward offers withheld different material. | Source programs' live identities, selection and edit guarantees, and durability on another person's system are unknown. No live connection, executable import, learning gain or ongoing service is a premise of the proposed order. |

Use the supported Library query on a complete checkout of the stated
revision when comparing project records. A successful query cannot
exclude a missing declaration. Retain synthetic cases for unavailable
systems. The product claims that require live behaviour wait for the
owners and conditions in the ledger.

## Coverage and telemetry

**Group 3 · 13 December 2026.** All 135 scope items have one
accountable package. Each of the 117 IN rows maps to at least one
deliverable in its home. The 10 OUT and 8 TBD rows have no production
mapping. There are 8 packages, 37 deliverables and 12 mapped objectives.
There are zero unassigned items, zero unmapped IN rows and zero unmapped
objectives.

| Package | IN | OUT | TBD | Deliverables |
| --- | ---: | ---: | ---: | ---: |
| PKG-01 | 13 | 0 | 0 | 9 |
| PKG-02 | 6 | 2 | 0 | 4 |
| PKG-03 | 29 | 2 | 0 | 6 |
| PKG-04 | 22 | 3 | 3 | 4 |
| PKG-05 | 20 | 0 | 3 | 5 |
| PKG-06 | 10 | 3 | 1 | 3 |
| PKG-07 | 10 | 0 | 1 | 3 |
| PKG-08 | 7 | 0 | 0 | 3 |

The envelopes are 10 S, 27 M, 0 L and 0 XL. Each of the 7 modules
has one steward and each of the 22 interfaces has one definer.
MOD-05 is the only new module. Its builder is DEL-04-01.
MOD-06 has three changes from two packages, DEL-03-01, DEL-04-02 and
DEL-04-03, serialized in Allocation. No contention is left untreated.
There are no unassigned roles, undefined examinations or recorded
dependency departures. There are 8 open product choices, 4 cost or access issues
covering 9 examinations, and 2 build or supplier issues.

## Open issues

Group 2 confirmed how to handle these open issues. Proceed with independent work and keep the affected claims open until the evidence or decision is available.

| Kind | Items and agreed treatment |
| --- | --- |
| Original product decisions · 8 | OQ-01 through OQ-08 remain open as SOW-109 through SOW-116. Permit the bounded comparisons. Reserve commitments about handoff support, live exchange, execution, the catalogue, direct surfaces, project facilities, standing classification and authoring support for their named owners. |
| Cost and access · H1 | DEL-01-05, DEL-01-07 and DEL-01-08 need measured cost or approved hosted wiring. Develop locally against the actual configuration first. Keep the required harness and independent review of every PR. Coverage advises reviewers. Use targeted local mutation only. Apply the budgets and recovery rules in AGENTS.md. Owner approval is separate for any required check or rules change. |
| Cost and access · H2 | DEL-02-03 needs a native failure exercise on the supported Mac. Keep an offline component comparison for frequent use. Require native window readiness before attributing a failure to the agent view. If this fails, revisit the host before relying on direct use. |
| Cost and access · H3 | DEL-03-05 and DEL-02-04 require the owner's real sign-in and candidate resources. Carry this work at qualification and retain a separate result for each offered harness. A missing witness leaves that case unverified. |
| Cost and access · H4 | DEL-08-02, DEL-05-05 and DEL-07-02 need independent participants and permitted material. Use fresh people for discovery and ordinary replays for comparison. A lack of participants leaves the human result open. |
| Build evidence · B1 | The current npm archive discrepancy remains unexplained. Verify a reproducible coverage provider under DEL-01-04 before treating a report as decisive. DEL-02-01 checks the chosen revision and packaging process. If #437 lands, revisit the affected contracts, resources, tooling and observations before proceeding against the changed baseline. |
| Supplier capability · B2 | Keep the current single-harness baseline for separable work. Hold installation where required, multiple harness selection, corresponding settings and restoration in SOW-020, SOW-025 and SOW-027 until verified against an approved capable build. DEL-03-01 and DEL-03-02 cannot establish those cases here. Keep DEL-03-05, affected release conclusions and OBJ-001 and OBJ-002 open in the meantime. The owner decides #437 separately. |

### Decision log

- **D-06.** Use the comparison of working alternatives as the first
  reversible experiment. A relationship can be varied without changing
  either original. Committing to a direct editing surface remains OQ-05.
- **D-07.** Preserve the current agent interaction and exercise it before
  expanding the workspace. Separate the rule for keeping a change from
  the view that proposes it. Delay shared infrastructure until an actual
  case requires that other owner.
- **D-08.** Give the verification work its own accountable home and
  use the existing desktop as its first subject. Keep all seven
  module roots under consequential review for now. Only fixtures
  exercise the alternative, and no exception to review is activated.
- **D-09.** Keep classification later. First gain experience of the
  activities and distinctions it might help someone notice. A successful
  simulation cannot authorize continuing work or distribution.
- **D-10.** Use the opt-in study build and manually selected copies in
  memory. Keep study code out of production, including the release
  bundle. Use that study build for DEL-08-02. Shipping an editor or
  adding native file access requires a separate decision.
- **D-11.** Choose a private, dependency-free package with an isolated
  compilation check for working alternatives. Keeping it inside the
  main compilation alone would allow accidental imports of UI code.
  Reconsider the boundary if the first two callers do not justify it.

## Companion inventory

| File | Package role | Authority |
| --- | --- | --- |
| [DECOMPOSITION.md](DECOMPOSITION.md) | Working surface | Basis, vocabulary, objectives, packages, structure, examinations, allocation, issues and rationale. |
| [ScopeLedger.csv](ScopeLedger.csv) | Authoritative companion register | Scope statements, classification, sources, homes, coverage and objective links. |
| [Deliverables.csv](Deliverables.csv) | Authoritative companion register | Work, roles, types, artifacts, reverse coverage, envelope and phase hints. |
| [ContextBudgetQA.csv](ContextBudgetQA.csv) | Authoritative companion register | Risk and treatment for each context envelope. |

## Handoff to project setup

Use the group 3 decision in [PR #441](https://github.com/sgttomas/chirality-app/pull/441)
and the merge commit whose decomposition matches the audited files.
Until both exist, this document supplies no accepted setup basis.

Carry the Product Structure, Interface Register and Allocation into
`execution/PRODUCT_STRUCTURE.md` as structure. Keep unbuilt locations
apart from the live map. Preserve the examinations, their carriers,
the integrated path and the holds above. Use the confirmed scope and
the actual implementation to author each selected `ScopeOfWork.md`.
Then record the consumer's needs in its `deliverable.yaml`, including
the [shared change sequences](#contention-and-work-outside-the-product).
Preserve distinct uses, the occasion for each input, its source and
any unresolved binding. Check suitability at the point of use.
