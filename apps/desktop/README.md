# The Chirality App

The [App](../../docs/PRD.md) uses Chirality Engine for its agent workspace.
The desktop shows projects and their threads on
the left, the conversation in the centre (a composer with attachments, `@`
thread mentions, the workflow picker, model, reasoning and access), the side
panel on the right (the thread's changes as diffs, the workflow in use, a
preview of a changed file), and first use (sign in, add a project folder,
start). Workflows come from the bundled Library edition and the project's own
`.chirality/workflows`. The app bundles the complete
[Library 4.0.0 release](https://github.com/sgttomas/chirality-library/releases/tag/library-v4.0.0)
named in `library.json`. Engine searches its 21 active methods under
`workflows/`. The picker features 14 of them. The preserved methods under
`preserved/workflows/` travel with the edition and stay outside discovery.
Project methods such as `review` remain available from the project.

Use the release asset below or point `CHIRALITY_LIBRARY` at the extracted
`chirality-library-4.0.0` directory containing `LICENSE.md`. The stager
checks the archive size, SHA-256 and enclosing directory when given the
archive. For either input it rejects links and checks all paths, contents
and owner execute bits before replacing the staged edition. The fonts'
licence (SIL OFL, with the IBM Plex copyright notices) is bundled under `licenses/`.

The app bundles the Codex `codex.json` names (0.171.0, OpenAI's release
package for Apple Silicon), whole with its layout, notices and licences, and
runs its `bin/codex`. `npm run codex` stages it from the archive or its
extracted folder, checking the archive's size and digest, the package's version
and target, every file against `codex.json`'s digest, and OpenAI's signature.
A build for any other target is refused. Codex's licence and notice (from its
source at `rust-v0.171.0`) are bundled under `licenses/codex/`.

It is built from the engine's parts (`sgttomas/chirality-engine`): the crate
`chirality-engine-tauri` and the package `@chirality/engine-ui`, both at one
engine revision named in `src-tauri/Cargo.toml` and `package.json` (a test
checks they agree). Both are fetched from GitHub over https.

Development builds are `Chirality Dev`, version `4.0.0-dev`, with the bundle
identifier `com.chirality.app.dev`, apart from an installed Chirality's name,
preferences, data and grants. A release is `Chirality`, with the identifier
`com.chirality.app` and its version, from `src-tauri/tauri.release.conf.json`;
it replaces Chirality 3 in place.

## Build

```sh
npm ci
CHIRALITY_LIBRARY="/path/to/chirality-library-4.0.0-source.tar.gz" npm run library   # once
CHIRALITY_CODEX=<codex-package-aarch64-apple-darwin.tar.gz, or its extracted folder> npm run codex   # once
npm run typecheck && npm test
(cd src-tauri && cargo test)
npx tauri build --bundles app
npm run check-bundle   # the built bundle's Library, a workflow step run from it, its Codex and that version, the fonts' licence
```

A release build, signed with a Developer ID Application identity from the
keychain:

```sh
APPLE_SIGNING_IDENTITY=<the identity> npx tauri build --bundles app,dmg --config src-tauri/tauri.release.conf.json
npm run check-bundle -- src-tauri/target/release/bundle/macos/Chirality.app
```

## Check local resources and native readiness

Use authorized local archives and a scratch Codex home. From this
directory, compare both release inputs and exercise failed replacements.
The comparison extracts separate reference trees. Set the two variables
to the absolute paths of the pinned Library and Codex archives.

```sh
export CODEX_HOME="$(mktemp -d)"
node scripts/resource-check.mjs --archives "$CHIRALITY_LIBRARY" "$CHIRALITY_CODEX"
```

To run the native comparison on an Apple silicon Mac, use a clean App
checkout with desktop dependencies installed, a populated locked Cargo
cache, Swift and a graphical session. Stage the selected trees in a
disposable checkout. Leave the local development port 1420 available.

```sh
npm run library && npm run codex
node scripts/resource-check.mjs --staged src-tauri
python3 ../../tools/native_window.py --inputs "$PWD/src-tauri" --contrasts
```

The observer builds the actual host and serves the compiled frontend
on its loopback development URL. A temporary script challenges the
webview and checks the displayed connection result. A separate Mac
process verifies the on-screen window and requests normal termination.
The trials use disposable homes with no sign-in or turn. Both app
identities add different projects in one shared scratch home. Each
reopens after both writes and must return only its own project through
the public client. The other launches have fresh homes. The trials
check the selected command family and grants, try the default
and overridden roots, and compare the configured supplier with an absent
one. The release identity trial adds a hidden window to check refusal
outside the main window. The extra window and the observation script
are confined to this exercise.

The launch deadline (`--timeout` in seconds) covers the webview and
the supplier together. A successful run reports elapsed times. An
unexpected failure names the last operation and retains the host log
in a private temporary directory. Keep that diagnostic local.

`--contrasts` also checks rejection of a blank page, a leftover process
and a newly compiled empty startup. For less frequent bundle checks,
use `npm run check-bundle` on the assembled application. Distribution,
live account behavior and signed release qualification have separate
requirements.

## Run

Open the built app; it runs its bundled Codex with your Codex home, or
`CODEX_HOME`:

```sh
CODEX_HOME=<a Codex home> \
  "src-tauri/target/release/bundle/macos/Chirality Dev.app/Contents/MacOS/chirality-app"
```

`CHIRALITY_CODEX_BIN` runs another Codex instead.
`CHIRALITY_WORKFLOW_ROOTS` (`:`-separated) replaces the bundled Library.
`npm run dev` runs the interface in a browser on a scripted engine
(`?scene=firstUse|empty|running|approval|question|diff|fork|home`).

## Try two accounts

With desktop dependencies installed, run `npm run dev:study` in this
directory. Open the local address it prints. Enter two passages, reverse
their order and try a variation of the relationship. You can still edit
the originals. Keep a copy for this session or discard the variation.
Closing or reloading the page clears the comparison.

For an optional worked example, [compare two maintenance access
needs](../../docs/examples/maintenance-access/README.md). The workbook
does the arithmetic. Bring only the two passages you want to compare.

**Agent** opens the same three panels as the ordinary desktop. The
browser uses a scripted client. Add `?scene=firstUse` to try setup.
**Scratchpad** returns to the comparison. Moving between views leaves
the agent session running and sends none of the passages.

`npm run build:study` writes only to `dist-study/`. Run
`npm run check:study` to rebuild and compare the ordinary, study and
ordinary outputs in sequence. The normal desktop still packages
`dist/` and starts with the agent view. Neither native configuration
selects the study.

On the isolated Mac setup above, add `--study` to the native comparison.
It also opens the study build with and without Codex, enters both
accounts, visits agent setup, returns and edits again. It leaves
setup before sign-in. The cancellation of a pending sign-in is a
separate simulated client exercise in the desktop tests.

### Ask about selected passages

Open **Prepare for Agent** in the study. Each nonempty line from
either account, the relationship or its variation can be chosen
separately. Filter
the passages and select the ones to include. Review without a
destination, or open a conversation in **Agent** and return to review
for that thread. Only the passages and note in the copy are intended
for transfer. Record references stay in this session.

After review, **Allow this copy** makes the text available for manual
copying. Paste into the intended conversation, inspect the composer
and send there yourself. A changed source, filter, purpose or thread
requires another review. Following a selection shows a candidate and
leaves the earlier copy addressed as before.

**I shared this copy** records your own account of what you carried.
If you discard or replace a review after allowing a copy, its text,
recipient and record reference stay together under **Sharing unconfirmed**.
You can say later whether you shared it. A new review grants no permission.
Paste a reply to compare it, then decline it or keep it separately.
An unknown outcome stays unknown until you report one. Withdrawing
permission cannot recall a previous disclosure. Keep any required
records separately. Reloading clears this study, including its local
account of transfers. The supplier controls conversation history.

## Check a workflow choice

From a clean App checkout with desktop dependencies installed, run these
commands in `apps/desktop`. Keep the report outside the checkout.

```sh
evidence=$(mktemp)
node scripts/workflow-choice.mjs > "$evidence" &&
  node scripts/workflow-choice.mjs --verify "$evidence"
```

The first test loads the desktop entry in the scripted first-use scene.
The others mount the App over Engine's recorded `workflow_turn`. They add
a synthetic signed-in state, another project and Library choices, read two
methods called `estimate`, then vary the selected source and list order.
They inspect the request at the public client transport. Separate return
cases use the recorded choice and a copy with that choice omitted.

The report identifies the App commit and tree, the recorded input and
the installed Engine UI files. It includes the initial choices, each
preview's source, text marker and send count, and the observed requests.
Verification checks for changes since capture, excluding nested
dependencies. It does not establish that the installed package originally
matched the selected revision. Use a fresh run for evidence of execution. Supplier receipt of
instruction text, native startup and real sign-in require their own checks.
On a change of recording, compare the installed bytes with
`packages/ui/src/testing/engine-data/workflow_turn.json` at the selected
Engine commit before revising the expected digest.

### Compare the returned conversation

Select the workflow on one of your earlier messages to open its path.
The panel reads the file available at that path now. If the method has
disappeared, the path can still be present in the conversation. A
missing record gives no basis for choosing another file with the same
name. The label uses the listed name for the exact path when available.
Otherwise it shows the end of the recorded path.

**Changes** can show a patch even after you decline it. The selected
Engine can return the same diff for a declined and an applied edit.
Use **Preview** to read the file as it is now. A missing file or a
different result does not establish what happened earlier. Stopping
a turn leaves completed edits in place.

The [return and receipt checks](../../tools/README.md#conversation-and-workflow-comparisons)
exercise these cases on recorded threads and a local substitute.

### Try a correction before keeping it

Start with a permitted project copy. Tell the agent what you would
change about a method. For instance, a drawing may show enough space
without showing when the crews are allowed to use it. Ask for a draft
in an ordinary project folder outside the workflow roots. In the
standard setup, `.chirality/workflow-drafts/` is outside discovery.
Check any configured roots first.

While an edit is waiting, open **Changes** in the side panel. Under
**Proposed changes** you can read the original patch text, including
lines the shorter formatted view may omit. Check the path and the
whole proposal before deciding. **Preview** reads
the file on disk. A declined proposal can still appear in history.

To try a draft once, copy its reviewed instructions into an ordinary
message with a small example. Check what you are sharing and the
thread's access before sending. No workflow selection is needed.
You can stop with that draft. Decline an unwanted replacement and check
the earlier version in a fresh thread. If you want to keep a revision,
review the full draft and any accompanying files first. Keep a separate
copy of the previous version outside discovery. Choose a distinct
name for a new method. Authorize replacement separately if you intend
to revise an existing project method.

The desktop lists project packages at
`.chirality/workflows/<name>/WORKFLOW.md`. After an approved change,
open a new thread, choose **Workflow** and read the **Project** entry
before using it. A Library method can have the same name. Check the
path and text. If the new version is missing, inspect the project file
and the chosen folder before trying again.

The [worked draft](../../docs/examples/maintenance-access/reconciliation/WORKFLOW.md)
shares a name with a supplied method for this comparison. It is a
single file outside both active roots. It is not installed.

## Checking the Engine pin

Run `python3 tools/engine_pins.py` at the repository root before npm
installation. Python 3.11 or newer supplies the TOML reader. The safety
scan and desktop pin tests use the same rule for both manifests and
lockfiles, including other Engine crates and later dependency tables.

After installing desktop dependencies and populating Cargo's cache,
run the following from the repository root in a scratch Codex home.
Use Python 3.12 or newer for the temporary archive extraction.

```sh
python3 tools/test_engine_pins.py
python3 tools/test_engine_identity.py
python3 tools/verify_engine.py
```

The last command uses the locked Cargo checkout as the Git reference.
It compares the installed UI and native sources, checks command
signatures and forwarding, regenerates bindings with Engine's tests
and repacks the UI offline. The cache must include the selected
Engine's test dependencies. A change to the Engine's package layout or
adapter conventions requires review of these comparisons.

For a digest discrepancy, repeat with
`--also-pack-with /path/to/another/bin/node`. The report preserves
both results. It requires the locked digest from at least one packing
and identical uncompressed tar bytes across both, in addition to the
file comparisons. Node 24.22.1 with npm 11.21.3 reproduces the present
lock. Node 24.5.0 with the same npm produces a different gzip stream
for the same tar. Recheck on a pin or toolchain change.

## Moving the engine pin

Change the revision in `src-tauri/Cargo.toml` and `package.json`, then
`npm install` and `cargo update -p chirality-engine-tauri` (in `src-tauri`).
npm writes the engine's `resolved` line in `package-lock.json` as `git+ssh`; put it
back to `git+https` (the pin test fails until it is).
