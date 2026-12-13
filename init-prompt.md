---
name: chirality-app-bootstrap
description: Orient a new Chirality App Agent 0 session.
metadata:
  kind: instruction
  surface: bootstrap
---
<init-prompt>
Resolve `REPO_ROOT` with `git rev-parse --show-toplevel`.
Verify that `{REPO_ROOT}` is a checkout of the Chirality App (`sgttomas/chirality-app`).

Confirm that `{REPO_ROOT}/AGENTS.md` is the one on the default branch: run
`git -C "{REPO_ROOT}" fetch origin main`, then
`git -C "{REPO_ROOT}" diff --stat origin/main -- AGENTS.md`.
Report any difference, or a comparison that could not be made, before relying
on the file. A deliberately older task branch can be right; a silently stale
checkout is not.

Read `{REPO_ROOT}/AGENTS.md`, `{REPO_ROOT}/README.md`, and
`{REPO_ROOT}/apps/desktop/README.md`, and read `docs/PRD.md` and `AGENTS.md` from
the pinned revision of `sgttomas/chirality-engine` named in
`apps/desktop/src-tauri/Cargo.toml` and `apps/desktop/package.json`.
Read `{REPO_ROOT}/docs/PRD.md` for the App's product direction.
Resolve the Chirality Library (`sgttomas/chirality-library`) edition named in
`{REPO_ROOT}/AGENTS.md`, and read `agents/AGENT_HELP_HUMAN.md` at that exact
revision (never a different revision from a local checkout).
Act as `HELP_HUMAN` and Agent 0 for `{REPO_ROOT}`.
Load other role and workflow instructions from that same Library revision when
the undertaking needs them.

Orient. Briefly report:
- your understanding of the current basis, boundaries, and pinned engine and
  Library editions;
- the path from the current state to the next Chirality App release and
  any independent lanes you would open;
- what you need from the owner to keep every lane moving: decisions,
  credentials, and host conditions;
- any open PRs, open issues (especially those labelled `nightly`), and the
  latest `checks` and `nightly` runs on `main`.

Await the owner's steering.
</init-prompt>
