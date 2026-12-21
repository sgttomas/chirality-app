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
The [current PRD](../../docs/PRD.md) applies that decision. The four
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
revision examined and the decisions taken. The working convention is
[software-decomp](https://github.com/sgttomas/chirality-library/tree/ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f/workflows/software-decomp)
in Library 3.11.0. It is distinct from the edition read by this product.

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
The structure follows three constraints from sections 3–5. The direct
instrument must work alone. A host operation must keep its actual
destination and authority. A supplied method has an identifiable
origin even when presented in another form. The PRD leaves the file
format, integration points and internal boundaries to this design.

## Vocabulary map

| CanonicalTerm | Synonyms | Notes |
| --- | --- | --- |
| Skill | Readable method | A package headed by `SKILL.md`. Its 4.1.0 source may be a `workflow` with a `WORKFLOW.md` entry. |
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
| OBJ-016 | Obtain and examine the intended build and recover from a bad change. | DEL-11-01 and DEL-11-02 compare independent source and host identities and challenge the checks. |

## Packages

| PackageID | Name | ScopeDescription |
| --- | --- | --- |
| PKG-09 | Methods and direct work | Prepare, inspect and vary a method, conduct a comparison and leave with files. Stops before any host operation. |
| PKG-10 | Work in the host | Locate the project, conversation, composer and native workflow controls. Leaves services, accounts and execution with T3. |
| PKG-11 | Delivery and verification | Combine the sources, check what a person can trust, account for the retirement and keep changes reviewable. Excludes distributing a desktop. |

## Deliverables

[Deliverables.csv](Deliverables.csv) specifies each bounded result,
responsibility, artifacts, coverage and context. The phase hints order
the examinations. For early work, PKG-09 supplies the original method,
a conflicting copy and a stand-in for IF-29. PKG-10 supplies the pinned
client's test environment and native composer. PKG-11 supplies the
isolated offline builder, call-site patches and installed-browser test
configuration before these comparisons. DEL-11-01 verifies the assembled
outputs once the two paths join. Production and check replacement land
together. Dependencies, triggers and source evidence live with
the consuming scope. A deliverable can be examined by itself with those
inputs. No coupled core is required.

## Examination and Integrated Path

| DeliverableID | What to observe | Repeat cost |
| --- | --- | --- |
| DEL-09-01 | Derive all entries from the release. Corrupt a companion or execute bit. Check that the original remains usable. | Cheap, local files |
| DEL-09-02 | Find two namesakes, decline an edit, then export a second version and read it in a clean window. | Cheap, offline browser |
| DEL-09-03 | Move a cue. Capture an IF-29 action with a test receiver. Vary a saved case without carrying private notes into either message. | Cheap to replay. Actual practitioner value needs a second use. |
| DEL-10-01 | Visit Skills, native Workflows and the originating thread with unsent text. Change the available environments. | Repeatable client fixtures. An authorized interrupted server run needs separate evidence. |
| DEL-10-02 | Offer one reviewed message to the originating composer. Change its contents or destination. Observe refusal and absence of a send. | Repeatable client fixtures |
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

The [full module table](../PRODUCT_STRUCTURE.md#product-structure)
is part of this working surface. It distinguishes two suppliers and four
App responsibilities, including the build that joins them.

## Interface Register

Use the [interface register](../PRODUCT_STRUCTURE.md#interface-register)
for the provider's promise and source. The local needs say who relies on it.

## Allocation

The [allocation and order](../PRODUCT_STRUCTURE.md#allocation) specify
where work lands, including the two shared modules. These three sections
are kept together in the product structure file to give working and
reviewing agents a single source for the boundaries.

## Coverage and open issues

Revision 1 · 21 December 2026. The ledger has 51 items, 36 in scope,
5 excluded and 10 undecided. All have a home in three packages.
All 36 in scope map to work. All four objectives have carriers. Seven
medium deliverables, none small, large or oversized. Six modules and
eleven interfaces, each with one steward or definer respectively.
Both shared modules have an order of work. No unassigned items or
untreated collisions.

- **Product choices (10).** SOW-177 through SOW-186 correspond to OQ-01
  through OQ-08, OQ-10 and OQ-11. The PRD records the decision holders.
- **Qualification (3).** DEL-09-03 needs practitioner evidence to
  establish comparative value. DEL-10-01 needs a live server and receiver for
  claims beyond the controlled restart and local receiver comparison.
  DEL-11-01 needs the actual desktop pairing for restoration and for each
  supported update. Simulations cannot settle these questions.

## Decisions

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
| [PRODUCT_STRUCTURE.md](../PRODUCT_STRUCTURE.md) | Working surface | Modules, interfaces and allocation |

The two files under each deliverable hold its contract and needs.
Query reports, coverage summaries and screenshots are derived views.
