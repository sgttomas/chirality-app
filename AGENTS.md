---
name: chirality-app-standing-instructions
description: How to work in Chirality App during the transition to T3 Code.
metadata:
  kind: instruction
  surface: standing
---
# Working in chirality-app

Chirality App is a general-purpose scratchpad for making instruments,
applications and the environment itself. Read `README.md` and `docs/PRD.md`.
Distinguish new work on a T3 Code frontend from the Engine-based desktop
that supports existing conversations. The proposed frontend uses Skills for
readable methods and Workflows for T3's executable programs. The Library
edition and the existing desktop still call readable methods workflows.

The App decides which operations to offer and what they may affect.
Independent Engine development has ended. App owns its transition.
Preserve the existing access path while REQ-02 and OQ-09 apply.

For the Engine-based desktop, read the Engine specification and `AGENTS.md` in
`sgttomas/chirality-engine` at the revision pinned in
`apps/desktop/src-tauri/Cargo.toml` and `apps/desktop/package.json`.
Use `docs/PRD.md` where present and `SPEC.md` on earlier revisions.

The Engine-based desktop is in `apps/desktop`. The earlier v4 code and its
governance documents are retired. They are kept at the tags
`app-v4/reference-main` and `app-v4/reference-interface`. See the pinned
Engine specification’s non-goals for the design choices to avoid.

Use the [accepted decomposition](execution/_Decomposition/DECOMPOSITION.md)
and [product structure](execution/PRODUCT_STRUCTURE.md) together. Check
the PRD basis and any later accepted changes before planning. The desktop
requirements, studies and open decisions have different standing.
Exercise the verification environment on the existing desktop before
dependent implementation. The study stays out of production.

## Finding the project records

Use an App checkout without staged copies of other projects. The Library
query walks the whole tree, including ignored files. A staged desktop
Library contains its own deliverables with overlapping IDs. If staged,
leave it intact and use a clean App checkout at the same commit for
committed comparisons. Inspect uncommitted work in the original separately.
Check the reported project revision and any errors before using the result.

For example, to trace the workflow picker, start at DEL-01-06. Check
which part tests the supplied text at dispatch and which needs a live
reply. Use the fetched base in `touches origin/main...HEAD` when local
`main` is stale. With `LIBRARY_ROOT` exported, the optional local
regression `python3 tools/test_project_entry.py` exercises the query
from a separate project and the staged-copy case.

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
(`ba23c9108b9ddb267ea1fc6ea1c12d5e4368740f`). The desktop bundle has
its own pin below. Examine shipped methods at the shipped
edition.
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

- Use the pinned Engine only through its API in the existing desktop.
  Bring unmet needs to App. Keep workspace and instrument design here.
  Keep trials separate from installed frontends and working profiles.
- The Engine-based desktop bundles the Chirality Library at
  tag `library-v4.1.0`, commit `3d7f6794cc0c180bff71706fe55ca86e71c3edaa`;
  changing it is a deliberate change.
- T3 Code is the upstream host for new work. Check its actual version
  before testing a custom frontend. Chirality 3.0.1 (tag `v3.0.1`)
  remains a design reference for the existing desktop.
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

PRs are change records, not test gates. Three things before a PR merges:

1. **Hosted check (`harness` in `.github/workflows/checks.yml`):** safety scans
   on every change (conflict markers, forbidden paths or files — staged Library
   or Codex trees, Codex homes, session records, credentials, API tokens or
   private keys — plus HTTPS and cross-lockfile revision agreement for all
   engine pins). Every route checks tracked ownership, required step
   justifications and inputs read from documentation. All PRs require
   independent review. On code, affected build inputs or uncertainty
   run `npm run typecheck`, `npm run build`, `cargo check --locked`,
   the build boundary and source checks and the desktop workflow caller.
   Report changed-line coverage for review. Exercise the verification controls on
   changes to the checks and their inputs. Ordinary documentation keeps
   the short route. The router reports the compared commits and reasons.
2. **Evidence by use:** the author exercises the app or change locally at the
   head commit and records that commit, the commands run and safe-to-publish
   outputs in the PR. This repository is public; private evidence stays out of
   the PR and is kept where reviewers can read it until merge.
3. **Independent review:** follow "How agents are organised" above. For
   high-consequence changes — judged by effect, not file alone:
   Library/Codex staging or digest verification, bundle integrity, engine or
   dependency pinning, Tauri capabilities/CSP/runtime bootstrap, or release
   identity/signing — each reviewer runs the decisive check or comparison
   themselves at the reviewed commit rather than relying on the author's record.

When an interface changes, the independent reviewer checks the affected
`MustHold` conditions against the actual provider and callers. All seven
module roots retain review.

Changed-line coverage is advisory. Review gaps, unavailable measurements
and removed behaviour. Use only preinstalled native coverage tools. A failed
test or missing required evidence still blocks reliance. Use mutation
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
  high-consequence changes (staging/digest, pinning, capabilities/CSP/bootstrap,
  release identity — whether or not they touch the same file): while an earlier
  PR touching the same high-consequence area is open or armed, the later PR
  stays unarmed; once an earlier overlapping change lands on `main`, the later
  PR takes `main` and its reviewers repeat the decisive verification before it
  merges or is armed.

### Post-merge, nightly and release qualification

- `checks.yml` (`harness`) runs again on every push to `main`. For both
  workflows, failed and cancelled main jobs trigger a `nightly` issue
  report naming the commit and run URL. Check for missing reports.
- `nightly.yml` runs the full suite (`npm test`, `cargo test --locked`, plus
  typecheck, build and verification controls) on `main` nightly and on Agent 0's dispatch after a
  batch of merges. A scheduled run skips only when the most recently finished
  `nightly.yml` run on `main` passed at `main`'s current head (a pass followed
  by a failure at the same head does not skip; manual dispatch never skips).
- **Heavy qualification:** full staged `.app` build
  (`npx tauri build --bundles app`), `npm run check-bundle`, and live
  verification of shipped controls run once per release candidate, not per PR.
