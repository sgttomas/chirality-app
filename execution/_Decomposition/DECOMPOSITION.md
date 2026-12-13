# Chirality App · Software decomposition

**Working surface · Checkpoint group 1 · 13 December 2026**

The first decision is what work to account for. A person can try an idea,
change how an instrument works and use the change in the same job. If they
keep anything, two different outcomes matter. Another person may want the
same interaction to work tomorrow. They may instead want to start an
application the first person never imagined. An export can serve one use
and fail the other.

## Basis

| Item | Standing |
| --- | --- |
| Product | [`docs/PRD.md`](../../docs/PRD.md) at [`bad07ffdb141a3fa67c132b655d49ab59a8c3d58`](https://github.com/sgttomas/chirality-app/blob/bad07ffdb141a3fa67c132b655d49ab59a8c3d58/docs/PRD.md) on App `main`. |
| Decision | [PR #440, checkpoint B](https://github.com/sgttomas/chirality-app/pull/440). Accepted in full at `22a5c3af36847683b020a9a790cae46c1492cef8`. The reviewed and merged PRD share Git blob `d72b0f45b1adf5e9321800a1f8c946b4b2950064`. Supersedes [#438](https://github.com/sgttomas/chirality-app/pull/438). |
| Extent | All seven sections, no annexes or portions withheld. Section 3 limits this undertaking. Section 4 states desktop requirements. Section 5 gives intentions and conditions, §6 proposed trials and §7 open decisions. Their standing is unchanged. |
| Shared conditions | Preserve App and supplier authority, direct entry without an agent for every App-provided direct instrument, the supplied Library and existing work. Execution is subject to OQ-03. The App and Engine owners jointly decide before replacing a shared interaction. |
| Method | [`software-decomp`](https://github.com/sgttomas/chirality-library/tree/ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f/workflows/software-decomp) · `kind=workflow`, `source=bundled`, `sourceRootId=chirality-root`, `name=software-decomp`, role `WORKING_ITEMS`. Selected Library `library-v3.11.0` at `ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f` for this work. App continues to ship the edition in [library.json](../../apps/desktop/library.json). |
| Work record | `execution/_Decomposition/`. The pull request records each human decision at the corresponding examined commit. This first proposal makes no package assignments. |

### Additional direction and sources

The owner commissioned decomposition of the rebuilt App, setup from the
accepted result and early development of the verification environment.
Keep independent review in force. Treat existing implementation as evidence
of the starting point. The owner decides the scope proposed here, then the
division of work and the product structure, then the audited result.

The [scope ledger](ScopeLedger.csv) cites sources by line number at the
revisions above. For instance, `P:293-296 INT-01` points to the direct
entry condition in the accepted PRD. Each range belongs to the source
named by the letter before it.

| Key | Source and use |
| --- | --- |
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
  developing and examining the intentions, and the proposed engineering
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
and a proposed objective. A TBD row names the objective its resolution
would affect. Only IN rows will receive production mappings. Every row,
including exclusions, will have one accountable package at group 2.
The empty package and deliverable fields are intentional at group 1.

## Proposed objectives

The ledger maps each item to a primary objective. These are outcomes to
test, including questions the undertaking must be able to answer. The
means of examination and who carries them come with the structural proposal.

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

These are constraints and observations for the next decision. A file,
an existing package and a user-visible capability can have different
boundaries. Paths below refer to the App basis, relative to
[`apps/desktop/`](../../apps/desktop/) unless indicated. The observations
supply no extra product scope.

### What the work depends on

| Use | Needed input or decision | Source and limit |
| --- | --- | --- |
| Direct work | A way into the work that still functions when no supplier is available. | P:293-301, 643-647. [main.tsx](../../apps/desktop/src/main.tsx) starts the Engine store. [App.tsx](../../apps/desktop/src/App.tsx) renders the standard layout inside its provider. [At this pin](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/packages/ui/src/ui/StandardLayout.tsx#L30-L55) first use precedes the side panel. A tab alone would be unreachable. There is no selected direct editor. |
| Starting and directing agent work | The offered harness, supplier account flow, capabilities, project, thread, request and actual outcomes. | P:232-260. The App configures [the native adapter](../../apps/desktop/src-tauri/src/lib.rs). Engine owns the typed calls, generated bindings, events and supplier translation. Its [Tauri startup](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/tauri/src/lib.rs#L75-L99) requires a connection for commands. The pinned Codex app-server runs as a separate process. Supplier history may be incomplete. |
| Developing a workflow | The selected workflow root and project folder, method contents at use, and the person's choice to make a draft discoverable. | P:262-276. [workflows.ts](../../apps/desktop/src/workflows.ts) selects featured names. [Engine discovery](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/engine/src/workflows.rs#L12-L56) reads configured roots and `.chirality/workflows` under the project. [Preparation](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/engine/src/turns.rs#L156-L162) and [history](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/crates/engine/src/mapping.rs#L71-L79) can establish different things. |
| Trying a change and keeping the job alive | The actual subject, current authority, evidence of revision and the owning program's guarantees at the time of action. | P:178-200, 483-510. The webview uses Tauri IPC. App selects [capabilities](../../apps/desktop/src-tauri/capabilities/default.json) and [content policy](../../apps/desktop/src-tauri/tauri.conf.json). The present configuration supplies no App tools to the agent. [Preview](https://github.com/sgttomas/chirality-engine/blob/3c044f2bf11b642311bef577eda82c4abae3b5a7/packages/ui/src/ui/RightPanel.tsx#L140-L150) renders Markdown or text. OQ-02 and OQ-03 remain open. |
| Continuing elsewhere or teaching | A chosen offer, the recipient's own access, a new use and a way to observe which interactions still work. | P:397-409, 699-748. No common model, file format or runtime is specified. A recipient can learn from a demonstration even if the working control failed to travel. |
| Following a correction or a classification | Where available, the governing project records, their revisions, declared needs, assignments or permitted examples and actual coverage. | P:411-481. A missing record, unavailable comparison or unread case leaves a limit. The PRD assigns no common service to hold cross-project history or distribute findings. |
| Packaging and verification | Matching external revisions, selected resources, licences, platform, build identity and the means of replaying a meaningful check. | [Desktop guide](../../apps/desktop/README.md), [build inputs](../../apps/desktop/src-tauri/build.rs), [release identity](../../apps/desktop/src-tauri/tauri.release.conf.json) and [bundle checks](../../apps/desktop/scripts/bundle-check.mjs). A frontend build alone omits the native bundle and live handoff. |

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

SOW-123 through SOW-135 propose the additional work and its constraints
under OBJ-012. The next group must place the means of verification ahead of
the work that relies on them. A choice to run focused checks locally,
on a PR or on main depends on what they establish and their measured cost.
Keep the controls specific to App's real build and user paths. No change
to required checks or review authority follows from this proposal.

## Open decisions and record

| Decision | Present disposition |
| --- | --- |
| D-01 · Basis | Start from the whole amended PRD. Keep the desktop requirements, intentions, comparisons and conditions at their stated strength. Use the rebuilt desktop as the starting implementation. |
| D-02 · First inquiry | Begin with ordinary material where it serves. Preserve a route for direct work even when an agent furnishes the environment. Compare a product handoff with independent further creation. |
| D-03 · Open product choices | SOW-109 through SOW-116 correspond to OQ-01 through OQ-08. The ledger carries the decision owners and timing. For shared work retain the [Engine questions referenced by App](../../docs/PRD.md#7-open-decisions), including the joint replacement decision. |
| D-04 · Enabling work | The owner authorized establishing the development environment. The scope and objectives here are proposed for confirmation. Selection, boundaries and order of specific contributions belong to group 2. Retain independent review even as automation improves. |
| D-05 · Applicability | Use the selected 3.11.0 methods for this undertaking. Keep the App's separately selected runtime inputs unchanged. Revisit affected decisions if a source changes. |

## Companion inventory

| File | Package role | Authority |
| --- | --- | --- |
| [DECOMPOSITION.md](DECOMPOSITION.md) | Working surface | Basis, vocabulary, objectives, structure signals and decision rationale. |
| [ScopeLedger.csv](ScopeLedger.csv) | Authoritative companion register | Structured scope, status, sources, notes and objective mappings for this candidate. |

**Checkpoint group 1.** Confirm or correct the basis, normalized scope,
vocabulary, objectives and structure signals together. The next proposal
will assign the work and set out the product structure for examination.
Project setup begins from the accepted, merged decomposition.
