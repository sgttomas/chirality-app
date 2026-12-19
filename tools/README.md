# Local checks for a desktop change

Run from the App root on a clean, committed branch. Fetch the base first.
Use a scratch Codex home. Keep reports outside the checkout. The desktop
uses Node 24 (24.15 or newer for jsdom), `npm ci` in `apps/desktop` and a
locked Cargo build on a Mac. Use Python 3.12 or newer and PyYAML.
`tools/test_project_entry.py` needs `LIBRARY_ROOT` exported as the absolute path to
the separate Library checkout in
[the project instructions](../AGENTS.md). Leave staged Library trees out of the checkout used for project queries.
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

## Conversation and workflow comparisons

From the App root, exercise the integrated view over the selected
Engine's recordings with the following command.

```sh
(cd apps/desktop && npm test -- src/study/addressing.test.tsx scripts/return.test.mjs src/study/workflow.test.tsx)
```

The tests compare actual client arguments for attachments, mentions,
turn settings and forks. They follow assignment messages and nested
subagents by ID. The second sender, concurrent requests, refusal and
the return with a missing file event are constructed variations. A
local stand-in writes an allowed file in a temporary directory. It
executes no recorded command. The comparison reads the file before
and after Stop, and checks the historical diff separately from the
preview and a later edit. No result here establishes live supplier
behaviour, sign-in or choice between multiple harnesses.

For the separate receipt comparison on an Apple silicon Mac, use an
absolute path to the parent containing the staged `library/` from the
[resource check](../apps/desktop/README.md#check-local-resources-and-native-readiness).
Keep it outside this checkout and use a populated Cargo cache.
Set `CHIRALITY_TEST_CODEX` to the absolute path of the approved Codex
0.174.0 executable. The probe checks it against Engine’s tested version.

```sh
python3 tools/workflow_receipt.py --inputs "$STAGED_INPUTS"
```

This local command checks the staged inputs on both sides of the
trial. It compiles a disposable caller offline against the selected
Engine and dependency versions. A simulated signed-in view drives the
public client through a private process. The separately installed Codex executable
uses a new home, read-only turns and a scripted receiver on loopback.
No account or external model is used.

The comparison checks the active catalogue against the supplied index.
It opens each method through Engine and compares its path, summary and
full text with the supplied files. It challenges discovery on disposable
project copies, reads both methods named `software-prd`, reverses their listing
order and compares the received instructions against the selected file.
Replacing a project method must change the next receipt. Removing it
must yield none. After restart the path, a later file at that path,
its removal and a simulated omission of the path are separate cases.
The same local command requests three single-file patches in the
temporary project. The supplier runs with read-only access and requests
approval. The probe restricts supplier answers to the three known files and
their expected contents. Through the App it declines one, allows
another and stops the third turn after a permitted write. The supplier
performs the writes. Compare its response, direct reads, visible diffs
and previews before and after restarting the client and supplier.

At this pin the declined patch appears in the returned history with
the same completed flag as the applied one. The refusal is known from
the answer and supplier response. The missing file is a separate
observation. A returned diff alone cannot establish either outcome.
The caller and receiver are outside the application and the hosted
test run.

The same command then exercises a project method named
`reconciliation`. It starts from a synthetic earlier version beside
the supplied namesake. Engine's recorded `file_change` is adapted to
the proposed files. The comparison checks the exact pending text in
**Changes** before either decision. Tests include new files and edited
lines that can be mistaken for patch headers. A local stand-in writes to independent files
in the temporary project on **Allow**. The actual Engine reads the file
for preview and lists the methods. The draft stays outside discovery.
One ordinary message carries the draft text with a synthetic question.
The receiver checks the exact text with no selected workflow. Its
scripted answer is visible on reopening that thread.

Refusal must leave the complete project workflow tree unchanged. A
fresh thread then sends the prior method. After a simulated acceptance,
another thread sends the reviewed revision at the same path. The
loopback receiver checks both bodies. Reopening the earlier thread
shows the current file at its recorded path. The supplied tree is compared
before and after each branch.

The hosted comparison in `scripts/method-reuse.test.mjs` uses a recorded
client and temporary files. The separate local command is needed to
observe actual discovery and receipt. Neither exercise registers a
method for a person or establishes a live agent's response to it.

## Conversation upgrades

Before an Engine upgrade, compare the App's earlier and candidate pins.
Use a clean checkout with Git history, a populated offline Cargo cache for
both revisions, Node 24 and approved local executables. Set
`CHIRALITY_TEST_CODEX`, `CHIRALITY_TEST_CLAUDE` and `CHIRALITY_TEST_AGY`
to their absolute paths. Use the App commit or tag immediately before the
upgrade for `PREVIOUS_APP`. Repeat `--previous` for other starting versions.

```sh
python3 tools/conversation_upgrade.py --previous "$PREVIOUS_APP"
```

The command always includes the first App main commit with Engine 0.5.0
(`c0ebd5b2f`). It compares the development and release identifiers and
checks the native startup declarations at both revisions before launching
any supplier. It builds separate clients of Engine's public API from each
App pin and lock. Equal pins give a restart comparison only. Record the App
and Engine revisions and observed harness versions.

Each supplier gets a disposable profile and a local scripted model. Start
two conversations per harness with different facts in the same project.
A fresh App profile must neither list nor open them. In the original App
state, the candidate must restore all six IDs, their harnesses, settings
and messages. Codex must offer a model and reasoning level distinguishable
from its defaults. Reopen the threads in reverse order. Each receiver must
see its own earlier question and reply followed by the new question. All
twelve turns must reopen again. A missing revision, executable or cache
leaves the comparison open.

This local command holds the supplier executables fixed. Checking the
declared configuration cannot establish which profiles the installed App
actually uses. Before integrating changes to App identity, state location
or harness configuration, test the in-place upgrade on the packaged builds
with the owner under [DEL-03-05](../execution/PKG-03/DEL-03-05/ScopeOfWork.md).
Repeat on the release candidate, including any supplier update and a
skipped App version when available. Use isolated profiles and keep the
evidence private.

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
Full nightly and manual runs include the controls. To compare a specific
Library selection fault in both languages on a disposable copy, run
`PYTHONPATH=tools python3 -m unittest test_control_trials.ControlTrials.compare_variants`
from the root. This optional trial times baseline, variant and restoration.
Keep it and general diff mutations out of routine PR, push and nightly jobs.
Use them locally when a consequential assertion is in doubt. Before making
any such run required, bring the owner its distinct findings, equivalent
variants, timeouts, repeat cost and the direct regression alternative.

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

Use the log and job summary to examine uncovered, unmapped and unmeasured
changes. A missing base, tool or invalid report confers no coverage credit.
Coverage gaps and unavailable measurements are advisory. The local commands
keep diagnostic exit codes. A failing test command still fails the job.
Require the decisive behavioural evidence regardless of measured coverage.

Measure elapsed time from job start to finish on GitHub, excluding the
queue. Compare each harness to six minutes and each full nightly to ten.
Record queueing, retries, runner time and maintenance separately when
assessing cost. The 45-minute runner timeout is an emergency limit.
Report overruns to the owner. Investigate duplication or a concrete defect
within existing authority. Before adding required time, changing obligations
or attempting a second cost or reliability repair to a control within 30
days, bring the owner the failure protected, unique findings, measured
costs and alternatives. Reassess controls at phase close.

## Main recovery

The reporting jobs request a `nightly` issue for failed or cancelled main
jobs. Cancellation can prevent reporting. Check runs directly as well,
preserve the original result and alert the owner if a notice is missing.
The integrator disarms affected PRs under the [merge rules](../AGENTS.md#merge-order-and-main-health).
All existing main harness and full-suite obligations remain required.

For a diagnosed interruption allow one retry at the same revision. A timeout
never passes. Diagnose another failure and recover missing inputs or runners.
Restore evidence at the original revision where possible. If a repair or
revert is required, exercise its new revision. Lift a hold only when the
verified tree contains the change and covers every missed obligation,
including affected diff ranges and exact artifacts. A later unrelated pass
cannot clear it. Release qualification remains due at release.
