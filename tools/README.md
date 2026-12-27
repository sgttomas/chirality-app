# Build, use and recover Chirality

## Source selection

The App uses the web client of [T3 Code 0.1.18](https://github.com/pingdotgg/t3code/tree/54edf6af83e72fefa86c2977afdd762b9075101c)
at `54edf6af83e72fefa86c2977afdd762b9075101c`. The desktop is a
separate prerequisite for the hosted view. The original methods come
from [Library 5.4.0](https://github.com/sgttomas/chirality-library/tree/f07ba047d05c061531b3fb4cf20a43d592a39fdc)
at `f07ba047d05c061531b3fb4cf20a43d592a39fdc`. Compare
[upstream.json](../frontend/upstream.json) and the
[Library pin](../methods/library.json) with the actual sources before
changing either. Project authoring uses the same Library revision.

Use [the build commands](../README.md#build) from the App root. T3
specifies Node 26.15.1. The npm lock includes pnpm 12.26.0 and the tools
for independent use. A fresh host build also installs the selected
workspace dependencies from T3's frozen lock. No install hooks, provider
setup, sign-in, session import or T3 development runner are needed.
Set `CHROME` to an absolute Chromium executable if the standard Google
Chrome application path is unavailable.

For direct work alone, `npm run inputs -- "$inputs" --library-only`
omits T3. You may instead set `LIBRARY_SOURCE` to an existing clean
export of the pinned Git tree without a `.git` directory, and `T3_SOURCE`
to a local Git repository containing the selected tag. Neither source
is edited. The complete release digest includes names, content and owner
execute bits. Keep sibling trees and staged projects outside this checkout.

## Direct work

`npm run build` creates `dist/Chirality.html`. Open it directly. It
embeds the interface, readable methods and notices. It needs JavaScript
and supports file access and clipboard operations you choose. Closing or
reloading clears unsaved work. Reopening a comparison restores its two
arrangements and notes. The case does not include conversations or a
copy of every method in the window.

The 32 supplied Skills retain the Library 5.4.0 release files byte for
byte, including **Engineer the environment** and its companion comparison
guide. Read **Source and conditions** for the qualified identity, revision,
original package digest and links to shared prerequisites. **Show source**
displays the entry. A brief carries only the chosen instructions and steering.
The Framework view takes its 12 questions directly from `create-skill`’s
matrix resource. Only **Add to brief** copies a question into your steering.

**Save package** writes `skills/<name>/` with the entry, `execution.json`
and all companions. The ZIP also carries `LICENSE.md` and `SOURCE.json`
at its root. The record identifies the original package and whether
the entry is a local edit. The original digest applies only to the
unchanged package. Shared tools and other Skills remain prerequisites
at the linked revision. Saving a package does not register it.
Its contents can include source code.
Choose the destination and keep drafts outside provider discovery and
executable workflow folders.

To compare with ordinary tools, open the same Skill in a text editor
beside stock T3. Prepare two messages from the same request and move a
single sentence from the first message to the next reply. Give the same
opportunity to each participant. Try a project where that advice would
be wrong. Have a colleague reopen one case without the chat. Compare
what had to be reconstructed, who did the work and what the change let
them do. Include the cost of adapting to the next host. A browser replay
establishes mechanics only.

## Desktop selection and recovery

1. Check **About T3 Code** and compare the installed version with the
   pin. Inspect changes in `frontend/`, `methods/`, `tools/` and both
   locks. The host controls [usage reporting](https://github.com/pingdotgg/t3code/blob/v0.1.18/docs/user/telemetry.md),
   sharing, server settings, approval modes and the agents it uses.
2. Keep the fresh build directory in a location you control. Run
   `npm run verify -- "/absolute/build/folder" DIGEST` with the
   separately retained SHA-256 of `inventory.json`. An optional third
   argument gives the installed `.app` path. The default is
   `/Applications/T3 Code (Beta).app`. Verification checks the desktop
   bundle identifier, version, notices, inventory and file permissions. It does
   not authenticate the builder or sign the application.
3. Save work before switching. If you trust this particular build,
   select **View → Use Custom Frontend…** and the verified **web**
   directory containing `index.html`. Inspect the resolved path before
   **Trust and Use**. The local owner, an administrator or anyone able
   to replace that directory could supply different code later. The
   host can reload changes without a second confirmation. Build every
   revision at a new location.
4. In a conversation, open **Skills** beside the chat (from the sidebar,
   right-panel **+**, command palette or `/skills`); when no conversation
   is open, the sidebar opens the full Skills page. When a provider has no
   installed skills, `$` points to `/skills`. **Add to message** always
   adds the skill itself (even while viewing a companion file) as a
   removable quote on its own line at the end of the message (regardless
   of caret position), with a short provenance note naming the edition,
   edited state and companion locations, so the agent receives the text
   the person read without disturbing existing words, attachments or
   settings. While the item is in the message, the button reads **Remove
   from message** and removes only the characters added (and every
   identical copy). From the **Brief** tab, **Add brief
   to message** inserts into an empty draft as plain editable text and
   into a started draft as a removable quote. When the panel is maximised
   over the chat, the destination conversation appears at the top of the
   panel. From the full Skills page, **To draft** offers the reviewed text
   above the originating composer and shares the same deduplication and
   checks; nothing is inserted until confirmation.
   Changed (including a changed environment session), busy,
   pending-question, queued-edit, open-code-block, duplicate-click or
   oversize text (`32,000` characters for a quote, `120,000` for the
   expanded message including attachments) is refused plainly without
   truncation so **Copy** stays available.
   Avoid concurrent writers. A different tab's saved draft can be
   detected, but T3 offers no atomic reservation across clients.
   The native draft can persist after insertion. Use the normal composer
   for commands, attachments and mentions. T3 can turn Markdown links
   such as those in the data-app-spec Skill into file mentions. For those
   briefs, use Copy or Save and inspect any actual composer references.
   Sending and delivery are
   separate from inserting text.
5. To leave, or before installing another host version, save your
   work and choose **View → Restore Bundled Frontend** in the desktop
   menu. Check the bundled interface after restart. Restoring the UI
   cannot reverse a command or recover a replaced file. Do not select
   a mismatched, writable, missing or changed build.

The [upstream guide](https://github.com/pingdotgg/t3code/blob/v0.1.18/docs/user/custom-frontends.md)
describes the host facility. For an update, compare both Git revisions,
patches, supported platforms, locks and adjacent client behaviour.
Exercise the same task against the new version, including a named
unavailable environment. Retain the bundled client until the proposed
combination has been examined. Never overwrite an older trusted path.

## Finding the project records

Each deliverable has a locality, `execution/PKG-nn/DEL-nn-nn/`, holding
only `ScopeOfWork.md` and `deliverable.yaml`; code, tests, schemas,
fixtures and validation references live outside `execution/`. From the
App repository root (with Git/HEAD, Python 3.12+, PyYAML and the
selected Library checkout at the absolute path `LIBRARY_ROOT`), run:

```sh
PYTHONPATH="$LIBRARY_ROOT" python3 -B -P -m tools.deliverables --project . neighborhood DEL-nn-nn
PYTHONPATH="$LIBRARY_ROOT" python3 -B -P -m tools.deliverables --project . touches origin/main...HEAD
```

Keep `-B` when running the Library's tools. Without it Python writes files
beside them, and the build then refuses that Library as altered.

Use a clean App tree without other projects inside it; the query walks
ignored directories too. If a staged copy is present, leave it intact:
use a clean export in a separate Git checkout at the same revision for
committed comparisons and inspect uncommitted work in the original.
Check the reported revision, differences and errors before relying on
the result. A query that fails is not an empty answer: read the files
directly and report the check unavailable.

For example, to trace a change to draft insertion begin at DEL-10-02,
follow the need for a reviewed message to DEL-09-03 and the need for a
reliable return route to DEL-10-01, check which test uses a stand-in
and which exercises the actual caller, and use `origin/main...HEAD`
when local `main` is stale.

## Before integrating the views

Run `node --test tests/preparation.test.mjs` after the locked install.
This checks the offline builder on a substitute control and the compiler
on valid and invalid inputs. To try the host first, export the named T3
revision to scratch, apply only the `apps/web/vite.config.ts` change
from `frontend/artwork/shell.patch` and use the frozen web dependencies.
Set `CHIRALITY_CHROME` to the installed browser. From `apps/web` run
`../../node_modules/.bin/vp test run --project unit src/components/workflows/workflowPane.logic.test.ts`
and `../../node_modules/.bin/vp test run --project browser src/components/workflows/WorkflowInbox.browser.test.tsx`.
These tests use the upstream views without the Chirality controls.

The main [decomposition](../execution/_Decomposition/DECOMPOSITION.md)
contains the structure, allocation and order. Keep the setup copy in
[PRODUCT_STRUCTURE.md](../execution/PRODUCT_STRUCTURE.md) synchronized.
With the project Library selected per [AGENTS.md](../AGENTS.md), check the
actual default entry from the App root.

```sh
python3 -B "$LIBRARY_ROOT/tools/validation/validate_decomposition_registers.py" execution --families XRG,STR
python3 -B "$LIBRARY_ROOT/tools/validation/validate_setup_crosschecks.py" execution --strict
```

## Hosted verification

Apply the [flipped testing pyramid](../AGENTS.md#testing-policy-flipped-pyramid)
to every new PR. Use end-to-end (E2E) tests for real user, caller or
system paths, such as quoting cells in a draft through the browser.
Use integration tests for core domain contracts, including `MustHold`
invariants, known answers such as the exact edits in a workbook comparison,
and irreversible safety or segregation boundaries. Write no mocked unit
tests or tests tied to internal helpers or implementation details. Before
removing a legacy test, verify that these two layers protect every
contract and safety boundary it covered.

- `npm run project` checks declared inputs, scopes, warrants, safety
  controls and the schedule decision. Run `node .github/scripts/safety-scan.mjs`
  on the tracked tree as well. Ordinary prose stops here.
- `npm run direct` checks types, the real catalogue and damaged inputs,
  builds the offline file and drives it in an isolated browser. Set
  `VERIFIED_BASE` to the base SHA for advisory changed-line coverage.
  It counts mapped source lines with at least one executed offset in
  the standalone client. Use coverage only to diagnose gaps, never as a
  gate, target or reason on its own to add tests. Review unmeasured host,
  build, removed and unmapped lines separately.
- `npm run frontend -- --check` assembles a disposable client, checks
  the actual host types, exercises its composer, navigation and workflow
  fixtures, and checks startup and asset integrity. The web tests use
  T3's simulated environment. No agent receives the test messages.
  The full web typecheck uses the locked native TypeScript 7 compiler and
  includes ES2024.Collection for the shared report’s Map.groupBy calls.
  Diagnostics report file count, memory use and elapsed time. The project
  scanner uses TypeScript 6’s preProcessFile API to read imports. The
  offline typecheck stays on that compiler via tsc6.
  The web client uses T3's local translation system and English fallbacks.
  Its controls can be localized without translating an instruction or
  changing a saved case. The independent file uses English.
  Workbook tests write their own files, because the repository holds no
  binary inputs. Try a changed viewer on workbooks saved by Excel too.
- Add `--full` for the wider caller suite, the interrupted workflow
  comparison and selection and restoration through the desktop service.
  These use a temporary database, a test receiver, in-memory settings
  and a recording window. The desktop tests use a dedicated Node config
  because the upstream desktop suite would install Electron. Do not run
  the upstream global setup as part of this check.
- The full route also runs T3's own conversation tests with the look on
  the page. Three of them time a scroll and need the eight cores T3 gives
  them, so a smaller computer, the hosted one included, leaves out those
  three. Run `--full` on eight cores before relying on a change to the
  conversation, its styles or its typefaces.
- The hosted `harness` runs on pull requests, `merge_group` checks and
  pushes to `main` on `ubuntu-latest` (with `CHROME=/usr/bin/google-chrome`).
  It reports the compared commits and reason. Method Markdown,
  licences, locks and host patches are product inputs. Unknown
  changes and integration controls, including host patches, take the full
  route.
- `nightly` runs the full E2E and contract suite on `main` at the stated
  revision, nightly and on Agent 0's dispatch after a batch of merges.
  It uses `macos-15` and includes macOS `.app` verification.
  Query both workflows, including skipped, failed and cancelled jobs. Measure
  job time excluding queue against six minutes for the harness and ten
  for nightly. Report overruns and investigate duplication without
  dropping required evidence.

## Main recovery

Both workflows report failed or cancelled jobs on `main` through
`nightly` issues. Require real-time alerts to Agent 0 for failures,
cancellations and timeouts alongside those reports. Verify delivery
separately against the commit and run URL. Neither the absence of an
issue nor the absence of an alert proves `main` passed.

Before merging or arming, inspect the latest `checks` and `nightly` runs
on `main` and open `nightly` reports. Check for missing alerts and reports.
Hold all work on a regression, reported violation, failed test or
unexplained crash, except a reviewed repair or revert. Preserve
the original failure. For a diagnosed interruption retry the same
revision once where possible. A timeout has no passing result. Keep
affected work and dependents on hold until the missing evidence is
restored. If the extent is unknown, hold all work. Confirm the required
evidence, the repair where necessary and a healthy `main` before lifting
the hold.
