# Local checks for a desktop change

Run from the App root on a clean, committed branch. Fetch the base first.
Use a scratch Codex home. Keep reports outside the checkout. The desktop
uses Node 24 (24.15 or newer for jsdom), `npm ci` in `apps/desktop` and a
locked Cargo build on a Mac. Use Python 3.12 or newer and PyYAML.
`tools/test_project_entry.py` needs `LIBRARY_ROOT` exported as the absolute path to
the separate Library checkout in
[the project instructions](../AGENTS.md). Leave staged supplier and
Library trees out of the checkout used for project queries.
The native build creates ignored resource directories even with an
external Cargo target directory. For a read-only source checkout use a
disposable clone at the same revision. Install desktop dependencies
before invoking Cargo so the font licence is present.

```sh
export CODEX_HOME="$(mktemp -d)"
export LIBRARY_ROOT="${LIBRARY_ROOT:?Set the absolute path to the selected Library checkout}"
(cd apps/desktop && npm ci && npm run typecheck && npm test && npm run build)
(cd apps/desktop/src-tauri && cargo check --locked && cargo test --locked)
python3 tools/check_structure.py
python3 tools/source_hygiene.py --base origin/main
python3 -m unittest discover -s tools
PYTHONPATH="$LIBRARY_ROOT" python3 -P -m tools.deliverables --project . touches origin/main...HEAD
```

The structure check compares Git files, compiler inputs, imports, native
targets, resource mappings and licence presence with the live structure.
The source check reads the whole tracked source set, including tests and
tooling. It reports errors and separate reasons for independent review.
The changed-test signal includes deletions. A suppression needs a specific
reason (`--` after the directive in a comment, `reason` in a Rust lint
attribute). Reviewers still judge the reason and the test's purpose.

## Changed product source

These commands use the merge base with HEAD. For a main push use
`--direct --base "$before"` with the exact previous commit. They need
the desktop's own installed dependencies. Rust measurements use the
locked, populated Cargo cache, cargo-llvm-cov 0.8.7 and the matching
LLVM tools component. Rust variants use cargo-mutants 27.1.0. The local
comparison used Rust 1.100.1. Follow the project download rules for
any missing tools.

```sh
python3 tools/changed_coverage.py --base origin/main
python3 tools/changed_mutations.py --base origin/main --list
python3 tools/changed_mutations.py --base origin/main
```

Coverage runs fresh tests for the affected languages. It compares the
changed sources with V8's original TypeScript locations and LLVM's
native regions and line records. Review `outside_execution_map` for
non-executable lines and possible mapping gaps. The web report includes
untaken branches. The native comparison follows LLVM's line counts,
so a covered Rust line can still contain an untested branch. A missing source,
incomplete map or stale input cannot establish coverage. Use
`--all-lines` for a diagnostic of existing gaps, including native startup.
For the separate request and history check, see
[Check a workflow choice](../apps/desktop/README.md#check-a-workflow-choice).

The mutation command copies the selected tree and dependencies, builds
and tests a clean control, changes one expression at a time, restores
each file and repeats the control. A caught variant lists its failing
tests. Inspect the cited assertion for relevance. A surviving variant,
unsupported line, invalid build, skipped test and timeout have different
meanings. The time limit is per command and can be set with `--timeout`
in seconds. Allow extra time for a cold native build.

Both commands report the compared commits. Exit 1 identifies a miss or
survivor. Exit 2 means a comparison was unavailable or inconclusive.
An invalid variant remains inconclusive even if valid variants were
caught. Listing variants gives no test verdict. A whole-function
replacement challenges the function as a unit. Inspect the reported
span and any unsupported lines before drawing finer conclusions.

Both commands report removed lines by their old path and line numbers
for review. They cannot exercise absent code. With only removed product
lines the result is inconclusive (exit 2). On mixed changes the measured
result applies to the new lines. Check removed behavior against the
caller and acceptance criteria separately. A documentation-only change
reports no changed product lines.

## Hosted verification

The required `harness` compares the checked Git commit with the PR merge
base or previous main commit. Its report names affected readers and
separate review reasons. A reason flags what the reviewer must examine.
Every PR retains independent review, including a documentation change
with no special reason.

The short route checks safety, tracked inputs and required steps.
Code changes, inputs to additional checks and uncertain changes retain
the desktop builds and typecheck, then exercise the source rules and
the workflow caller. The control suite reads desktop code, configuration,
release notices and project records. Changes to those inputs run the
suite, including when an ordinary refactor changes the source used in
a negative example. Judge high-consequence effects from the actual change.
Full nightly and manual runs include that exercise. It times a fixed
change in each language on a disposable copy. This measures the cost
of a baseline, a variant and restoration
without selecting the placement of general diff-scoped mutation runs.
The workflow checker uses the system Ruby YAML parser. The control
runner checks the Node and Python suites against the
[verification checks](../execution/PKG-01/DEL-01-08/deliverable.yaml)
before it runs them.
Hosted checks verify the project query's working directory and the
workflow links used to distinguish a preview, its selected destination
and the available history. The complete query exercise against the
separately selected Library remains local.

Run these from the clean repository root with the desktop dependencies
and locked native build already present. Set `base_ref=main` to use
the local branch in a standalone checkout without a remote. Confirm
the printed base and head before relying on the result.

```sh
head=$(git rev-parse HEAD)
base=$(git merge-base "${base_ref:-origin/main}" HEAD)
GITHUB_EVENT_NAME=pull_request GITHUB_BASE_SHA="$base" node .github/scripts/classify-changes.mjs
node .github/scripts/safety-scan.mjs
python3 tools/check_workflows.py
python3 tools/tracked_inputs.py
python3 tools/harness.py caller --head "$head"
python3 tools/harness.py coverage --head "$head" --base "$base"
python3 tools/harness.py controls --head "$head"
```

Read the coverage result and the job summary. Missing native tools
produce an **unmeasured** warning with the revision and affected files
in the log. This does not fail the hosted job. It leaves a merge hold
for the integrator until the author and an independent reviewer can
measure the same revision locally. A missing base requires the actual
comparison before integration. An uncovered measured line, failed
comparison or missing report fails the job. Native measurement uses
only preinstalled tools. No provider is installed by the check.
Report an unavailable local mutation tool as an unperformed comparison.
Mutation placement is still open. A missing tool supplies no evidence
that the tests detect an incorrect result.

The full-suite job checks the tested commit before marking it verified.
On a main failure the existing reporting job owns the failure notice.
The App integrator checks the notice, disarms queued work and holds
other changes until the repair or revert has restored health. No new
workflow permission is granted. Follow [the project’s merge
rules](../AGENTS.md#git-prs-and-merging) for overlapping changes.
