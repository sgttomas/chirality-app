---
name: chirality-app-standing-instructions
description: How to work in the Chirality App, rebuilt on the Chirality engine.
metadata:
  kind: instruction
  surface: standing
---
# Working in chirality-app

Chirality App is a general-purpose scratchpad. Workflow is its first
instrument. Read `README.md` and `docs/PRD.md` for the App's purpose,
responsibilities and the distinction between desktop requirements and
product intentions.

The App owns the workspace and decides which operations to offer and what
they may affect. Chirality Engine makes agent harnesses available to
applications, exposes application operations to agents and supplies
reusable interactions. Other applications can use Engine independently
and define their own operations and rules.

For the implementation, read the Engine specification and `AGENTS.md` in
`sgttomas/chirality-engine` at the revision pinned in
`apps/desktop/src-tauri/Cargo.toml` and `apps/desktop/package.json`.
Use `docs/PRD.md` where present and `SPEC.md` on earlier revisions.

The app is in `apps/desktop`. The earlier v4 code and its governance documents
are retired and no longer on `main`; they are kept at the tags
`app-v4/reference-main` and `app-v4/reference-interface`. What v4 learned
about Codex is in the Engine specification. See its Non-goals for the
design choices to avoid.

## How the work is organised

This section applies once the App has an accepted decomposition.

The decomposition names the packages and deliverables, listed in
the accepted decomposition or its deliverable register. Each deliverable has a
locality, `execution/PKG-nn/DEL-nn-nn/`, holding only its
scope of work (`ScopeOfWork.md`: what the part must achieve, under what
conditions, and what would show it adequate) and its needs and code paths
(`deliverable.yaml`); code, tests, schemas, fixtures and validation references
live in the project's code locations, outside `execution/`. The scope leads: where code and scope disagree, the
difference is work to do or a finding to report.

From a purpose, find the part in that list, open its scope, then check its
declared inputs and consumers with `<query> neighborhood DEL-nn-nn`. From a
change, ask which deliverables it bears on: `<query> touches main...HEAD`.
`<query>` is `python3 -m tools.deliverables --project <REPO_ROOT>`, run from the selected Library root with Git/HEAD, Python 3.12+ and PyYAML. Read the scope and its needs, then the code. A query that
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

No agent approves its own work. Every pull request is reviewed before it
merges; the only exception is the one the project's verification rules state
for ordinary within-boundary code pull requests under an owner-accepted gate.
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

## How to work

- Use Engine only through its API. Take unmet needs for shared agent
  capabilities to Engine. Keep workspace and instrument design in App.
- Workflows come from the Chirality Library. The edition the app bundles now
  is tag `library-v3.8.0`, commit `535a3b299f499eb42656f482530d97f18b4eafb2`;
  changing it is a deliberate change.
- T3 Code is the pattern for the agent interface; Chirality 3.0.1 (tag
  `v3.0.1`) for the design language only.
- Keep modules small and single-purpose (about 600 lines at most), types at
  every boundary, and tests on data the engine produced.
- Interface text: say what the person needs, once. No explanatory text,
  warnings or disclosures they did not ask for. No reviews of wording.

## Boundaries

- Development and tests use a scratch Codex home, never `~/.codex`.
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
   engine pins), and build and typecheck (`npm run typecheck`, `npm run build`,
   `cargo check --locked`) on code changes; doc-only changes (root `*.md`,
   `LICENSE*`, `apps/desktop/README.md`, and `docs/**/*.md`) run the safety
   scans alone. No product test suite runs in `harness`.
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

### Merge order and `main` health

Agent 0 manages landing order and assigns conflict repair. These rules bind
both merging and arming auto-merge:

- **Failing `main` comes first:** before merging or arming auto-merge, Agent 0
  reads any open `nightly`-labelled issue and checks the latest `checks` and
  `nightly` runs on `main`; a failure in either run is a failing `main`. A
  failing `main` is repaired or reverted before anything else merges or is
  armed, and already-armed PRs are disarmed. Only the repairing PR may merge.
- **Clean merges stay put:** a PR that merges cleanly is not updated or re-run
  merely because another PR touched the same file, **except** for overlapping
  high-consequence changes (staging/digest, pinning, capabilities/CSP/bootstrap,
  release identity — whether or not they touch the same file): while an earlier
  PR touching the same high-consequence area is open or armed, the later PR
  stays unarmed; once an earlier overlapping change lands on `main`, the later
  PR takes `main` and its reviewers repeat the decisive verification before it
  merges or is armed.

### Post-merge, nightly and release qualification

- `checks.yml` (`harness`) runs again on every push to `main` and opens or
  updates a `nightly`-labelled failure issue if it fails on `main`.
- `nightly.yml` runs the full suite (`npm test`, `cargo test --locked`, plus
  typecheck and build) on `main` nightly and on Agent 0's dispatch after a
  batch of merges. A scheduled run skips only when the most recently finished
  `nightly.yml` run on `main` passed at `main`'s current head (a pass followed
  by a failure at the same head does not skip; manual dispatch never skips). A
  failure opens or updates a `nightly`-labelled issue naming the commit and run
  URL.
- **Heavy qualification:** full staged `.app` build
  (`npx tauri build --bundles app`), `npm run check-bundle`, and live
  verification of shipped controls run once per release candidate, not per PR.
