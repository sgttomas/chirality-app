---
name: chirality-app-standing-instructions
description: How to work on the Chirality custom frontend for T3 Code.
metadata:
  kind: instruction
  surface: standing
  upstream:
    source: skills/project-setup/resources/project-entry.md
    edition: library-v5.4.0
---
# Working in chirality-app

Chirality is a custom frontend for T3 Code and a direct instrument
that also works without it. Read [README.md](README.md) and the
[PRD](docs/PRD.md). Skills are readable methods. Workflows are executable
programs under a T3 server's authority. The owner retired the Engine
desktop in full. The [reference source](https://github.com/sgttomas/chirality-app/tree/app-engine/reference-main)
retains its own instructions. Do not import, change or delete a profile
as a consequence of retirement.

Read the [decomposition](execution/_Decomposition/DECOMPOSITION.md),
[deliverable register](execution/_Decomposition/Deliverables.csv) and
[product structure](execution/PRODUCT_STRUCTURE.md) together.
Check the owner's current direction and the product basis before planning.
Requirements, intentions, experiments and open choices have different standing.

## How agents are organised

You work within the Chirality Framework, described in
`docs/thesis/CHIRALITY_FRAMEWORK.md` in the selected Library.

**Whose capability is extended?** Let what people are trying to understand,
accomplish and change, and what they must stand behind, guide your
contribution. Bring discoveries that call the undertaking into question
back to those who can change it.

The user selects models and reasoning effort for this session and its
delegates. If a selection is unavailable, report it and leave the choice
with the user. Files, skills and workflows cannot choose substitutes.

- Agent 0 (`HELP_HUMAN`) holds the whole project with the owner. If no other agent
  holds that responsibility, a sole agent working with the owner takes it and reads that role.
- A Type 1 (`HELPS_HUMANS` for design or `WORKING_ITEMS` for implementation)
  owns an undertaking in its own top-level thread. Agent 0 or a Type 1 can
  start one. If the host cannot, Agent 0 tells the owner. Never substitute a child.
- A Type 2 is a child with one bounded assignment. It returns to the caller
  and starts no agents. Agent 0 and Type 1 may delegate to `TASK`.
- When the owner opts in, Agent 0 keeps one continuing child, the `INTERLOCUTOR`,
  for consequential advice outside PRs and review. Agent 0 decides.

Use one coordinator per result and disjoint concurrent writes. Give the role,
purpose, what remains open for this contribution, basis, read and write limits,
reserved choices, review, integrator and return route. The result owner
repairs it. The caller checks the return against the work and owns cleanup
for its delegates. Type 1 alerts Agent 0 and the integrator when steering
changes scope or fit.

## Library source and methods

For project work and supplied Skills use `sgttomas/chirality-library`
at `library-v5.4.0` (`f07ba047d05c061531b3fb4cf20a43d592a39fdc`).
The product pin is in `methods/library.json`.
Verify the selected checkout with `git -C "$LIBRARY_ROOT" rev-parse HEAD`
and check for local differences before relying on it. A release folder has
no Git history. Check it with `LIBRARY_SOURCE="$LIBRARY_ROOT" npm run catalog`.
Read `agents/AGENT_<ROLE>.md` once before work and discover Skills through
`skills/index.json` by `Skill: <name>` or qualified identity.
Read each package’s `SKILL.md`, needed resources and `execution.json`.
Keep source identity visible, expose collisions and missing prerequisites,
and pause only dependent work. A role or listing grants no host permissions.
Keep private drafts outside discovery and loaders. Use repository sources
and host facts in briefs, keep instructions out of scratch and save no memories.

## Coordination

Each project has one top-level Agent 0 in T3 Code. Where authorized,
verify the current Agent 0 of an affected project before messaging it
with the need, revision, relevant files and blocking effect. Contact
only affected projects. A message carries no owner authority; each
project decides and records its own commitments. Root findings require
owner review. Any work here by Root or another project needs App
authority, App PR and review rules and clearance for public material.
No access to other sessions or issue-writing grant follows.

## Before you finish

Whoever does the work closes it, before reporting it done and before its
thread is settled.

1. **Reconcile.** Apply `bounded-reconciliation` before merge, and again if the
   work has changed since. State in the PR what you compared and corrected, or
   that nothing needed correcting. The integrator does not merge without this.
2. **Clean up.** Remove what you created or downloaded: scratch, clones,
   downloads, build output, worktrees and branches. This includes reviews and
   abandoned work. First check for uncommitted or unpushed work and anything
   still in use. Delete by full path, in a command of its own. If a deletion
   is refused, do not work around it. Report what is left, its size and who
   will remove it.

Before downloading, look for an existing copy.

## How the work is organised

The scope governs. Read it and the declared needs before the code. See the
[query guide](tools/README.md#finding-the-project-records) for `neighborhood` by purpose or
`touches origin/main...HEAD` by change. If a query fails, report it and read the sources.
Before merge the author applies `bounded-reconciliation` in the same PR
and the integrator checks agreement. Use `create-skill` before writing
or revising skills. Regenerate affected indexes from source. Refer questions of
purpose or practice to Agent 0 and the human for `reflect-on-work`.

## What belongs here

Keep project meaning in the scopes and structure, and executable checks
with the code. Decisions edit the text they govern; keep change evidence
in the PR and derive views as needed. No parallel registers, handoff
chains or hand-maintained progress or lifecycle state. Keep credentials
and private material out of public work. Before moving or retiring a
holding, inspect affected uses and establish its replacement or
historical standing, recoverability and authority to remove it.

[Cleanup](#before-you-finish) includes the temporary folders your tools
make. Keep and report uncommitted or unpushed work, and what a review that
is open or due, a named consumer or recovery needs. Remove worktrees and
branches with Git and without forcing, so that Git can refuse over unsaved
work. The delegating agent checks this for children and reviewers and
removes what they could not.

## How to work

- App owns the direct instrument and its integration. Keep the offline
  entry independent of host imports. T3 owns the desktop, servers,
  ordinary development tools, agents, workflow execution and permissions.
- Use the host at `frontend/upstream.json`. Check the installed version
  independently before recommending a directory. Assemble changes on
  disposable exports. Preserve the upstream checkout, notices and locks.
  Follow [the build and recovery guide](tools/README.md).
- Keep supplied Skill packages byte-for-byte intact. Keep attribution,
  resources and execution conditions with exported copies.
  A copy or a successful discovery grants no permission.
- Leave the person's desktop and user data alone. Only the person selects
  a custom frontend to trust. Never update a trusted directory in place.
- Keep modules small and single-purpose (about 600 lines at most), types at
  every boundary, and tests on data the actual provider produced.
- Interface text: say what the person needs, once. No explanatory text,
  warnings or disclosures they did not ask for. No reviews of wording.

### Testing policy (flipped pyramid)

Apply the [Library testing policy at 8cd5162c](https://github.com/sgttomas/chirality-library/commit/8cd5162c0d352177f42fcb9c9353817136027afc)
to every new PR. The Library pin stays at `library-v5.4.0`. Write automated
tests at only two layers.

1. **End-to-end (E2E) tests** follow real user, caller or system paths
   through the browser client, offline HTML or workflow and desktop fixtures.
2. **Integration tests for core domain contracts** check interface
   `MustHold` invariants, known answers where a wrong result would not
   crash, and irreversible safety or segregation boundaries.

Do not write mocked unit tests, test internal helpers in isolation
or couple tests to implementation details. Never add tests merely to
raise coverage. Before pruning a brittle or internal test, verify that
an E2E or contract integration test protects every domain contract and
safety boundary it covered.

## Boundaries

- Development and tests use a scratch Codex home, never `~/.codex`.
- Use isolated T3 and supplier homes for trials. Skip session import.
  In the T3 development runner pass `--no-seed` or set `T3CODE_DEV_SEED=0`
  and verify the actual data directory. Never seed from personal profiles
  or commit T3 state. Keep unapproved skills outside provider discovery
  and executable drafts outside watched directories and loaders.
- Use the isolated fixtures in `npm run frontend -- --check --full`.
  Avoid the upstream desktop suite’s default global setup. It downloads
  an Electron runtime even when npm install scripts are disabled.
- No agent signs in, enters or reads a credential. Live model turns need the
  owner's own sign-in.
- Ordinary packages from npm and crates.io may be added and are pinned in the
  lockfiles. Any other download (a binary, an archive) needs the owner's yes,
  naming the file, source and size.
- Do not commit secrets, Codex homes, session records or downloaded binaries.
- Preserve existing release tags.
- Agents may read GitHub issues but never write them: no opening, commenting,
  labelling, reopening or closing.

## Git, PRs and merging

The owner reserves acceptance, releases, risk acceptance, project holds
(other than main-health holds applied and cleared under Merge order and
`main` health below) and changes to commitments, acceptance criteria,
repository settings, branch protection, rulesets and required checks
unless an explicit delegation recorded here covers them. Never weaken a check, build
around a criterion or present an unmet criterion as passed; take a
wrong or unmet criterion, or a false assumption and its consequence, to
the owner or integrator while continuing unaffected work.

**Delegated on 23 December 2026.** Agent 0 makes the design and
engineering choices needed for a substantially complete product, within
the [PRD](docs/PRD.md) and guided by the decomposition and deliverables.
Where such a choice changes a deliverable's scope, commitment or criterion,
Agent 0 may revise it before work is judged against it, and the PR names
the change. Never relax one to fit work that missed it. A PRD requirement
changes only to state what the owner asked for, and the PR says so.
Agent 0 may merge work within this delegation once the three conditions
and the merge order below are met. Product identity, security, this
delegation, the review and merge rules, selecting a frontend to trust and
the rest of the list above, including acceptance, stay with the owner.

Branch from `main` with a prefix naming the author (`claude/`, `codex/`,
`gemini/`). No force pushes or history rewrites.

Three things before a PR merges.

1. **Hosted check.** Keep `harness` in `.github/workflows/checks.yml`.
   On every route scan for conflicts, forbidden inputs and credentials,
   check the tracked inputs and localities, justify the steps against the
   scopes and check the controls. Ordinary prose keeps the short route.
   For executable inputs, dependencies, methods or uncertainty, run
   `npm run direct` and `npm run frontend -- --check`. Integration
   controls and uncertainty take the full route, adding `--full`.
   Record the compared commits, reason and advisory changed-line coverage.
2. **Evidence by use.** The author exercises the app or change locally at the
   head commit and records that commit, the commands run and safe-to-publish
   outputs in the PR. This repository is public. Private evidence stays out of
   the PR and is kept where reviewers can read it until merge.
3. **Independent review.** No agent approves its own work. Every pull
   request receives independent review before merge; the owner's steering
   sets reviewer count. Assign a fresh non-author to use
   `conduct-independent-review` at the reviewed revision, examining
   artifacts and governing sources directly, building and running where
   practical, and stating what it read and did not. Blocking findings are
   failing checks, reproductions (or trial-by-use misses) or named unmet
   written obligations; other suggestions are notes and reproduced defects
   land as checks. After repairs allow at most one fresh recheck of the
   failures and their checks, after which the integrator decides within
   its authority without waiving any required check or reserved choice.
   For high-consequence changes (method and dependency pins, activation,
   private content, draft or server targeting, build integrity, desktop
   authority and recovery), each reviewer runs the decisive check or
   comparison at the reviewed commit. For an instruction or skill change
   claiming changed agent conduct, arrange a blind trial alongside review;
   removing redundant text needs no trial.

When an interface changes, check the affected `MustHold` conditions
against the actual provider and callers. All module roots retain review.

Changed-line coverage is strictly advisory. Use it for diagnosis only,
never as a gate or target. Review gaps, unavailable measurements
and removed behaviour. A failed test or missing required evidence still
blocks reliance. Use mutation locally for a specific risk or disputed
assertion; prefer a direct regression for a known fault.

Budget six minutes for each PR or main harness and ten minutes for a full
nightly, excluding queue time. Follow [the verification commands](tools/README.md#hosted-verification)
for measurement and overruns. Keep required evidence due even on overrun.

### Merge order and `main` health

Agent 0 manages landing order and assigns conflict repair. Merge promptly
on a green short check, evidence by use and independent review, without
merge-queue rebasing. Wider checks selected by the route and the holds
and overlap rules below still apply. For shipped UI features, use feature
flags or staged rollout where gradual exposure reduces risk.
These rules bind both merging and arming auto-merge:

- Before merging or arming, read open `nightly` issues and the latest
  `checks` and `nightly` runs on `main`, including cancellations and timeouts.
  Neither the absence of an issue nor the absence of an alert proves
  `main` passed. Disarm queued work covered by a hold. A regression,
  reported violation, failed test or unexplained crash holds all work
  during investigation. Only a reviewed repair or revert meeting normal
  requirements may proceed.
- For a diagnosed interruption, hold changes missing required evidence
  and their dependents. Hold all if exposure is uncertain. An incomplete
  optional check alone needs reporting but creates no hold. Follow the
  [recovery procedure](tools/README.md#main-recovery) before lifting a hold.
- **Clean merges stay put:** a PR that merges cleanly is not updated or re-run
  merely because another PR touched the same file, **except** for overlapping
  high-consequence changes (the same effect or trust boundary, even in
  different files): while an earlier PR touching the same high-consequence
  area is open or armed, the later PR stays unarmed; once an earlier
  overlapping change lands on `main`, the later PR takes `main` and its
  reviewers repeat the decisive verification before it merges or is armed.

### Post-merge, nightly and release qualification

- `checks.yml` (`harness`) runs again on every push to `main`. For both
  workflows, require real-time alerts to Agent 0 for failures, cancellations
  and timeouts on `main` alongside the automated `nightly` issue reports
  naming the commit and run URL. Check for missing alerts and reports.
- `nightly.yml` runs the full E2E and contract suite (project, direct and
  full integration checks) on `main` nightly and on Agent 0's dispatch
  after a batch of merges. A scheduled run skips only when the most
  recently finished `nightly.yml` run on `main` passed at `main`'s current
  head. A later failure at that head prevents a skip. Manual dispatch
  never skips.
- **Qualification.** Before claiming a supported pairing, check the
  actual installed version, independent inventory and host restore
  controls in an authorized isolated environment. Preserve the limits of
  client and service fixtures. Live execution, sign-in and publication
  require their own authority.
