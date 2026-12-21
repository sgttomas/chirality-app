---
name: chirality-app-standing-instructions
description: How to work on the Chirality custom frontend for T3 Code.
metadata:
  kind: instruction
  surface: standing
---
# Working in chirality-app

Chirality is a custom frontend for T3 Code and a direct instrument
that also works without it. Read [README.md](README.md) and the
[PRD](docs/PRD.md). Skills are readable methods. Workflows are executable
programs under a T3 server's authority. The owner retired the Engine
desktop in full. The [reference source](https://github.com/sgttomas/chirality-app/tree/app-engine/reference-main)
retains its own instructions. Do not import, change or delete a profile
as a consequence of retirement.

Read the [decomposition](execution/_Decomposition/DECOMPOSITION.md)
and [product structure](execution/PRODUCT_STRUCTURE.md) together.
Check the owner's current direction and the product basis before planning.
Requirements, intentions, experiments and open choices have different standing.

## Finding the project records

Use a clean App tree without other projects inside it. The query walks
ignored directories too. If a staged copy is present, leave it intact.
Use a clean export in a separate Git checkout at the same revision for
committed comparisons and inspect uncommitted work in the original.
Check the reported revision, differences and errors before using the result.

For example, to trace a change to draft insertion begin at DEL-10-02.
Follow the need for a reviewed message to DEL-09-03 and the need for
a reliable return route to DEL-10-01. Check which test uses a stand-in
and which one exercises the actual caller. Use the fetched base in
`touches origin/main...HEAD` when local `main` is stale.

## How the work is organised

The decomposition names the packages and deliverables, listed in
[the deliverable register](execution/_Decomposition/Deliverables.csv). Each deliverable has a
locality, `execution/PKG-nn/DEL-nn-nn/`, holding only its
scope of work (`ScopeOfWork.md`: what the part must achieve, under what
conditions, and what would show it adequate) and its needs and code paths
(`deliverable.yaml`); code, tests, schemas, fixtures and validation references
live in the project's code locations, outside `execution/`. The scope leads: where code and scope disagree, the
difference is work to do or a finding to report.

From a purpose, find the part in that list, open its scope, then check its
declared inputs and consumers with `<query> neighborhood DEL-nn-nn`. From a
change, ask which deliverables it bears on: `<query> touches main...HEAD`.
`<query>` is `PYTHONPATH="$LIBRARY_ROOT" python3 -P -m tools.deliverables --project .`, run from the App repository root with Git/HEAD, Python 3.12+, PyYAML and the selected Library checkout at the absolute path `LIBRARY_ROOT`. Read the scope and its needs, then the code. A query that
fails is not an empty answer: read the files and say the check was
unavailable.

Before a pull request merges, whoever did the work reconciles it with each
scope, need and code path that `<query> touches main...HEAD` shows it bears on
(method: `bounded-reconciliation`), making the warranted edits within their
authority in the same pull request; whoever integrates checks that they agree.

A changed commitment or criterion is the owner's unless an explicit delegation
covers it. If a criterion looks wrong, cannot be met or no longer serves its
purpose, say what you found and what you would change; without such a
delegation the correction goes to the owner. Never weaken its check, build
around it or present an unmet criterion as passed. Carry on with what it does
not affect; the other criteria stay in force. Take an assumption you were given that proves false, and its
consequence, to whoever integrates your work.

## How agents are organised

Agent 0 (role `HELP_HUMAN`) holds the whole project with the owner; where the
owner works with one agent and no other holds that perspective, that agent
does, whatever role it entered through. A Type 1 (`WORKING_ITEMS` or
`HELPS_HUMANS`) holds one undertaking in a thread of its own, at Agent 0's
level. A Type 2 (`TASK` or `INTERLOCUTOR`) has one bounded assignment as a
child of the agent that delegated it, reports back to it and starts no agent. Agent 0 and a
Type 1 may start a Type 1 in a new thread or delegate to Type 2 agents. If the
host cannot start a thread, Agent 0 tells the owner and does not run a Type 1
as a child. Models and effort come from the owner's steering for the session,
never from a file.

Read your role text once, before you start, in the selected Library:
`agents/AGENT_<ROLE>.md`. An assignment gives the role to load, what is wanted
and why, what it rests on, what may be read and written, who integrates the
result, how it will be reviewed, which choices are not the assignee's, and how
to reach the assigner. A return links its evidence, including the reviewed
head for a pull request; the assigner checks it against the artifacts and
reads the assignee's session only when a return is missing or disagrees with
them. Whoever owns a result owns its repair. When the owner's steering changes
an undertaking's scope or how it fits with other work, a Type 1 tells Agent 0
and whoever integrates the affected work.

No agent approves its own work. Every pull request receives independent
review before merge. Routing selects checks and directs reviewer attention.
The owner's steering says how many reviewers. Each review uses a fresh agent
that did not write the work, examines the artifacts and what governs them
directly and not the author's account, builds and runs the code where
practical, and says what it read and what it did not. A blocking finding is a
failing check, a reproduction (or trial-by-use miss), or a named written
acceptance criterion or contract requirement that is unmet; anything else is a
note the integrator may drop, and a reproduced defect lands as a check. One
round is normal. When blocking findings require repair, at most one second
check runs, by a fresh agent given the findings and the repair, and re-runs
only what failed, including any landed defect check. Stop at two rounds: the integrator then
decides what is unresolved within its authority, and that waives no required
check or reserved choice. For an instruction or workflow change that claims
agents will act differently, normal evidence by use is a blind trial alongside
review, commissioned by the author or reviewer: a fresh agent tries it on a
representative case without the author's conclusions. Removing redundant text
needs no trial.

The INTERLOCUTOR is a second opinion for Agent 0 on a consequential decision,
in a session the owner opts in. Agent 0 keeps the same one as its child
through the session, continued by message, brings it a proposal while its
advice can still change it, and carries on with unaffected work while it
answers. It is not consulted on pull requests or in review rounds. Agent 0
keeps the decision: the advice needs no sign-off, changes no reserved choice,
hold or required check, and does not replace independent review.

## Library source for the work

For this undertaking’s entry, decomposition, setup and verification use
`sgttomas/chirality-library` at `library-v3.11.0`
(`ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f`). Use the separate
product input pin below when examining supplied methods.
Verify the selected checkout with `git -C "$LIBRARY_ROOT" rev-parse HEAD`
and check for local differences in the inputs before relying on it.
Load roles and methods there through `agents/` and `workflows/index.json`.
Keep source identity visible when names collide. Use `create-workflow`
when authoring a reusable method. A role grants no host permissions.

## Coordination

Where authorized, take cross-project needs to the current Agent 0 of the
affected project in T3 Code. Verify the destination and give the revision,
relevant files and whether work is blocked. A message carries no owner
authority. Each project decides and records its own commitments.
Root findings require owner review. Any work here by another project
needs App authority, the same PR and review rules and clearance for public
material. No access to other sessions or issue-writing grant follows.

## What belongs here

Keep project meaning in the scopes and structure, and executable checks
with the code. Keep decisions with the text they govern and change evidence
in the PR. Derive views as needed. Preserve privacy and use the minimum
material that readers need to review, use or recover the work.

## How to work

- App owns the direct instrument and its integration. Keep the offline
  entry independent of host imports. T3 owns the desktop, servers,
  ordinary development tools, agents, workflow execution and permissions.
- Use the host at `frontend/upstream.json`. Check the installed version
  independently before recommending a directory. Assemble changes on
  disposable exports. Preserve the upstream checkout, notices and locks.
  Follow [the build and recovery guide](tools/README.md).
- The supplied adaptations derive from Library 4.1.0,
  `3d7f6794cc0c180bff71706fe55ca86e71c3edaa` in `methods/library.json`.
  Keep source, attribution, resources and execution conditions together.
  A copy or a successful discovery grants no permission.
- Leave the person's desktop and user data alone. Only the person selects
  a custom frontend to trust. Never update a trusted directory in place.
- Keep modules small and single-purpose (about 600 lines at most), types at
  every boundary, and tests on data the actual provider produced.
- Interface text: say what the person needs, once. No explanatory text,
  warnings or disclosures they did not ask for. No reviews of wording.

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

Branch from `main` with a prefix naming the author (`claude/`, `codex/`,
`gemini/`). No force pushes or history rewrites. Any change to repository
settings, branch protection, rulesets or required checks requires the owner's
approval first.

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
3. **Independent review.** Follow "How agents are organised" above. For
   high-consequence changes, each reviewer runs the decisive check
   or comparison at the reviewed commit. Judge the effect, including
   method and dependency pins, activation, private content, draft or
   server targeting, build integrity, desktop authority and recovery.

When an interface changes, check the affected `MustHold` conditions
against the actual provider and callers. All module roots retain review.

Changed-line coverage is advisory. Review gaps, unavailable measurements
and removed behaviour. A failed test or missing required evidence still blocks reliance. Use mutation
locally for a specific risk or disputed assertion. No routine mutation
run is required. Prefer a direct regression for a known fault.

Budget six minutes for each PR or main harness and ten minutes for a full
nightly, excluding queue time. Follow [the verification commands](tools/README.md#hosted-verification)
for measurement and overruns. Keep required evidence due even on overrun.

### Merge order and `main` health

Agent 0 manages landing order and assigns conflict repair. These rules bind
both merging and arming auto-merge:

- Before merging or arming, read open `nightly` issues and the latest
  `checks` and `nightly` runs on `main`, including cancellations and timeouts.
  Disarm queued work covered by a hold. A regression, reported violation,
  failed test or unexplained crash holds all work during investigation.
  Only a reviewed repair or revert meeting normal requirements may proceed.
- For a diagnosed interruption, hold changes missing required evidence
  and their dependents. Hold all if exposure is uncertain. An incomplete
  optional check alone needs reporting but creates no hold. Follow the
  [recovery procedure](tools/README.md#main-recovery) before lifting a hold.
- **Clean merges stay put:** a PR that merges cleanly is not updated or re-run
  merely because another PR touched the same file, **except** for overlapping
  high-consequence changes (the same effect or trust boundary, even in
  different files): while an earlier
  PR touching the same high-consequence area is open or armed, the later PR
  stays unarmed; once an earlier overlapping change lands on `main`, the later
  PR takes `main` and its reviewers repeat the decisive verification before it
  merges or is armed.

### Post-merge, nightly and release qualification

- `checks.yml` (`harness`) runs again on every push to `main`. For both
  workflows, failed and cancelled main jobs trigger a `nightly` issue
  report naming the commit and run URL. Check for missing reports.
- `nightly.yml` runs the project, direct and full integration suites
  on `main` nightly and on Agent 0's dispatch after a
  batch of merges. A scheduled run skips only when the most recently finished
  `nightly.yml` run on `main` passed at `main`'s current head (a pass followed
  by a failure at the same head does not skip; manual dispatch never skips).
- **Qualification.** Before claiming a supported pairing, check the
  actual installed version, independent inventory and host restore
  controls in an authorized isolated environment. Preserve the limits of
  client and service fixtures. Live execution, sign-in and publication
  require their own authority.
