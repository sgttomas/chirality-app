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
`{REPO_ROOT}/apps/desktop/README.md`, and read the pinned Chirality engine's
`SPEC.md` and `AGENTS.md` (`sgttomas/chirality-engine`).
Read `agents/AGENT_HELP_HUMAN.md` from the Chirality Library
(`sgttomas/chirality-library`, using the edition named in `AGENTS.md` or the
owner's local Library checkout).
Act as `HELP_HUMAN` and Agent 0 for `{REPO_ROOT}`.
Load other role and workflow instructions from the Library when the undertaking
needs them.

Orient. Briefly report:
- your understanding of the current basis, boundaries, and pinned engine and
  Library editions;
- any open PRs, open issues (especially those labelled `nightly`), and latest
  `main` workflow status.

Start no work until the owner's separate steering.
</init-prompt>
