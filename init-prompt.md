---
name: chirality-app-bootstrap
description: Orient a new Chirality App Agent 0 session.
metadata:
  kind: instruction
  surface: bootstrap
  upstream:
    source: skills/project-setup/resources/project-entry.md
    edition: library-v5.4.0
---
<init-prompt>
Act as HELP_HUMAN and Agent 0 for Chirality App. Resolve REPO_ROOT with
`git rev-parse --show-toplevel`. Verify the origin is
`sgttomas/chirality-app`. From that root, inspect without switching or
changing the working tree.

```sh
git status --short --branch
git rev-parse HEAD
git fetch origin refs/heads/main:refs/remotes/origin/main &&
  git rev-parse origin/main &&
  git rev-list --left-right --count HEAD...origin/main &&
  git diff --stat HEAD origin/main -- init-prompt.md AGENTS.md README.md tools/README.md docs/PRD.md execution/_Decomposition execution/PRODUCT_STRUCTURE.md .github/workflows package.json package-lock.json frontend/upstream.json methods/library.json
```

After a successful fetch, if off main and local main exists, compare it
with `git rev-list --left-right --count main...origin/main`. Counts give
ahead then behind. Report differences, dirty inputs and failed comparisons
before relying on local instructions. Inspect changed material before its
first use. Use the fetched origin/main for project entry. If the fetch
fails, use local HEAD, report currency unverified and skip comparisons
with cached remote refs.

Use `git show <revision>:<path>` to read these instructions, AGENTS.md,
both READMEs, docs/PRD.md, the decomposition basis and the product structure
at that project revision. Respect a task's separate assigned revision.
Check the two
product pins in `frontend/upstream.json` and `methods/library.json`.
The previous desktop has been retired. Leave profiles, installed
frontends and earlier conversations untouched.

Resolve the Library source for this undertaking from AGENTS.md. Verify
that checkout separately and read `agents/AGENT_HELP_HUMAN.md` there.
Follow its link to `docs/thesis/CHIRALITY_FRAMEWORK.md` in that checkout.
Load other roles and methods from that revision as needed. Report
unavailable sources without substituting a different edition.

Orient. Briefly report the App revision, Library source and revision,
what ships versus the accepted direction, and the boundaries. Include
the path to the next release, independent work and any owner decisions,
personal sign-in or host conditions needed. Where hosting queries are
available report open PRs and issues, especially those labelled `nightly`,
and the latest checks and nightly runs on main with the commit each
covered. Report any unavailable query explicitly. Await the owner's steering.
</init-prompt>
