---
name: chirality-app-standing-instructions
description: How to work in the Chirality App, rebuilt on the Chirality engine.
metadata:
  kind: instruction
  surface: standing
---
# Working in chirality-app

This repository is the Chirality App, built on the Chirality engine
(`sgttomas/chirality-engine`). Read `README.md`, then the engine's `SPEC.md`
and `AGENTS.md`: the engine is the agent; this app is a plain interface for
using workflows with it.

The app is in `apps/desktop`. The earlier v4 code and its governance documents
are retired and no longer on `main`; they are kept at the tags
`app-v4/reference-main` and `app-v4/reference-interface`. What v4 learned
about Codex is in the engine's `SPEC.md`, and most of the rest is what not to
do (the engine's Non-goals list it).

## How to work

- Use the engine only through its API; what the app needs that the engine
  does not offer goes to the engine.
- Workflows come from the Chirality Library. The edition the app bundles now
  is tag `library-v3.6.1`, commit `82d07f79e5dad5b48f5795b84495b758805bf6a7`;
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
3. **Independent review:** every PR is reviewed before merge; no agent approves
   its own work. The owner's session steering sets reviewer count and model
   diversity. For high-consequence changes — judged by effect, not file alone:
   Library/Codex staging or digest verification, bundle integrity, engine or
   dependency pinning, Tauri capabilities/CSP/runtime bootstrap, or release
   identity/signing — each reviewer runs the decisive check or comparison
   themselves at the reviewed commit rather than relying on the author's record.

INTERLOCUTOR is not consulted on PRs or review rounds; it remains a seldom-used
second opinion for Agent 0 on consequential decisions.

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
