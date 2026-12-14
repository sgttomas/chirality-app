# Chirality App product structure

[Accepted division of work](_Decomposition/DECOMPOSITION.md#packages) · [Deliverables](_Decomposition/Deliverables.csv) · [Examinations](_Decomposition/DECOMPOSITION.md#examination-and-integrated-path)

Use the live tables to locate product code and the [allocation](#allocation)
to plan additions. Read each interface against its provider at the selected
revision. Update the structure with the affected change. A module steward
answers for adoption of an external component and its use in App. The
external owner retains responsibility for the implementation.

## Product Structure

The full structure separates the native host, webview and external
software because changes can cross processes and repositories. Dependencies
include runtime contracts. Each points to an earlier provider in the live
order. No departures are declared. All seven module roots carry
independent review. Check invariants at the affected interfaces even
where a change lands outside product code.

| ModuleID | Name | Responsibility | Hides | StewardPackageID | DependsOn | Runtime | Standing | HighConsequence | Locations | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| MOD-01 | Supplier sessions | Run the harness selected for each thread and retain supplier history. | Supplier protocols, installation and account handling. | PKG-02 | none | Child processes | external | yes | Engine pin and managed harness directory | Codex, Claude Code and Antigravity on Apple silicon. |
| MOD-02 | Supplied methods | Publish the selected Library edition and its methods. | Method content, roles, tools and catalogue maintenance. | PKG-02 | none | Resource files and separately invoked tools | external | yes | External · library.json | 4.0.0 in the desktop. Authoring uses 3.11.0. |
| MOD-03 | Desktop runtime | Provide the window, webview, IPC, resources and system integration. | Tauri, WebKit and native plugin implementations. | PKG-02 | none | macOS and webview | external | yes | External · Tauri and plugins | Versions from the paired dependency locks. |
| MOD-04 | Engine | Mediate agent work and supply the adapter and composable interface. | Process protocol, event reconciliation, thread routing and client bindings. | PKG-02 | MOD-01, MOD-02, MOD-03 | Native and webview | external | yes | External · Engine pin | One versioned public boundary. Reads methods by convention, without a Library build dependency. |
| MOD-05 | Working alternatives | Keep the original, a proposal and the current working copy distinguishable as a person changes their mind. | Which change still concerns the indicated subject and what survives refusal or interruption. | PKG-04 | none | In-memory TypeScript | exists | yes | apps/desktop/work/src/ | Private local package. No runtime dependencies or direct I/O. |
| MOD-06 | Desktop workspace | Compose direct work with the optional agent view. | Layout, attention, the choice of what to show or offer and the lifetime of views. | PKG-04 | MOD-02, MOD-03, MOD-04, MOD-05 | React in webview | exists | yes | apps/desktop/ (index.html and src/ only, excluding dedicated tests and test setup) | Only the explicit study entry uses MOD-05. |
| MOD-07 | Native host | Start and stop the desktop under its actual application identity and allowed operations. | Platform paths, configuration, registered plugins and bootstrap of the selected build. | PKG-02 | MOD-01, MOD-02, MOD-03, MOD-04, MOD-06 | Rust on macOS | exists | yes | apps/desktop/src-tauri/src/, apps/desktop/src-tauri/icons/, apps/desktop/licenses/ | Tauri packages the compiled frontend. IPC names and types come from MOD-04. |

### Checking the live layout

From the repository root with desktop dependencies installed, run
`python3 tools/check_structure.py` and `python3 tools/test_structure.py`.
These local checks compare the tracked inventory, live dependency order,
TypeScript membership, Cargo targets and configured bundle resources.
The working alternatives compile in a temporary folder with only
ECMAScript types. The ordinary build checks resolved modules, worker
bundles and original asset paths for working-alternatives and study
sources. The study's local stylesheet is a workspace asset. It has no
executable lines. The study imports MOD-05 through its public entry.
The web check uses Vite’s parser and resolver on App product files
separately from tests and build configuration. It checks the local HTML
entry and each direct import against the workspace and public packages.
It does not inspect code inside external packages or establish runtime
effects. Check installed contents and release identity separately.
Extend the check for old and new inputs before a move and repeat it
when a target enters the build.

### Ownership outside product code

Locations above start at the repository root. Count inline Rust tests
with their product source. Apply the following exclusions to the product
roots and account for their files separately. Each tracked path has one
disposition. An unrecognized path requires examination.

| Outside the product | Roots and inputs relative to the repository |
| --- | --- |
| Development and delivery | `.github/`, `tools/`, root `.gitignore` |
| Instructions, notices and project records | `AGENTS.md`, `CLAUDE.md`, `init-prompt.md`, `README.md`, `LICENSE.md`, `THIRD_PARTY_NOTICES.md`, `docs/`, `execution/`, `apps/desktop/README.md` |
| Desktop test and build inputs under `apps/desktop/` | `scripts/`, dedicated `src/**/*.test.ts`, `src/**/*.test.tsx` and `src/test-setup.ts`, including tests directly under `src/`. Also `work/tests/*.test.ts`, `work/package.json`, `work/tsconfig.json`, `tsconfig.json`, `vite.config.ts`, `package.json`, `package-lock.json` and `library.json` |
| Native inputs under `apps/desktop/src-tauri/` | `.gitignore`, `Cargo.toml`, `Cargo.lock`, `build.rs`, `tauri.conf.json`, `tauri.release.conf.json`, `capabilities/`, generated permission inputs under `permissions/` and separate integration tests under `tests/` when present |

Route an input with everything that reads it, including documentation.
A file outside a product root can change release identity or authority.
The manifest selects staged resources. Never count downloaded trees as
tracked product code. DEL-02-02 maintains the comparison for the bundled
instructions, including the contents generated by the Library stager.

## Interface Register

App paths in these rows start at [apps/desktop](../apps/desktop/) unless
otherwise stated. Engine pin denotes the common revision of the Cargo
and npm dependencies. IF-08 through IF-13 refer to that Engine tree.
A row marked `exists` identifies a boundary whose conditions still have
to be examined. Preserve the owning program’s rules through each route.

| InterfaceID | ProviderModuleID | Kind | Offers | MustHold | DefinedBy | ChangeRule | Standing | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| IF-01 | MOD-01 | command line | Harness installation and executable selection | Use Engine’s verified managed install for the platform. Explicit development overrides are separate. Tests use scratch homes. | Engine pin crates/install/src/versions.rs | in step | exists | Routed with: tools/conversation_upgrade.py, tools/conversation_upgrade.mjs, tools/conversation_probe.rs, src-tauri/src/lib.rs, src-tauri/build.rs, scripts/bundle-check.mjs, scripts/resources.mjs, scripts/resource-check.mjs, scripts/resources.test.mjs, tools/native_window.py, scripts/observe-window.mjs, tools/workflow_probe.rs, tools/workflow_receipt.py |
| IF-02 | MOD-01 | process | Harness sessions and supported controls | Each harness interprets its own settings, turns and requests. Engine handles the wire protocols. | Engine pin docs/harnesses.md | in step | exists | Do not extend supplier authority. Routed with: tools/conversation_upgrade.py, tools/conversation_upgrade.mjs, tools/conversation_probe.rs, src-tauri/src/lib.rs, scripts/workflow-receipt.mjs, tools/workflow_probe.rs, src/study/addressing.test.tsx |
| IF-03 | MOD-01 | process | Supplier sign-in and resumed conversation history | Credentials and history stay supplier-owned. Missing streamed text may remain missing. | Engine pin crates/core/src/routing.rs | in step | exists | Access through Engine only. No App reader of the private layout. Routed with: tools/conversation_upgrade.py, tools/conversation_upgrade.mjs, tools/conversation_probe.rs, src/history.tsx, scripts/return.test.mjs, scripts/patch-receipt.mjs, scripts/workflow-receipt.mjs, tools/workflow_receipt.py, tools/workflow_probe.rs |
| IF-04 | MOD-02 | cross-repository | Bundled Library tree and licence | One selected edition, whole, with executable bits, names and required resources preserved. | Library 4.0.0 release definition | in step | exists | Routed with: library.json, src/workflows.ts, scripts/library.mjs, src-tauri/build.rs, src-tauri/tauri.conf.json, scripts/bundle-check.mjs, scripts/resources.mjs, scripts/resource-check.mjs, scripts/resources.test.mjs |
| IF-05 | MOD-02 | command line | Queries over project records when invoked by practitioners | Use the selected tool revision on the stated project basis. Unknown or failed reads confer no assurance. | Library 4.0.0 tools/deliverables/README.md | in step | exists | Outside the running UI. Rehearsals name the edition actually invoked. |
| IF-06 | MOD-03 | process | Native window and webview bridge | Only registered commands and allowed webview resources are available. Distinguish the browser test transport. | Tauri 2.12.7 runtime API | in step | exists | Routed with: src-tauri/Cargo.lock, src-tauri/tauri.conf.json |
| IF-07 | MOD-03 | process | Dialog, notification and opener plugin APIs | Expose only the operations the host enables. Return refusal to the caller. | Tauri 2.12.7 plugin ACL specification | in step | exists | Dialog 2.8.4, notification 2.8.1, opener 2.7.3. Routed with: src-tauri/Cargo.lock, package-lock.json and plugin registration. |
| IF-08 | MOD-04 | cross-repository | Rust adapter, configuration and lifecycle | Use one Engine revision. Configure state roots per application identity. Only explicitly supplied App operations can be admitted. | Engine pin crates/tauri/src/lib.rs | in step | exists | Routed with: tools/workflow_receipt.py, tools/native_window.py, tools/test_native_window.py, tools/conversation_upgrade.py, tools/conversation_upgrade.mjs, tools/conversation_probe.rs, src-tauri/Cargo.toml, src-tauri/Cargo.lock, package.json, package-lock.json, src-tauri/src/ |
| IF-09 | MOD-04 | process | Typed commands, events, marks and answers | Command names, bindings, request identities and event sequence agree across the bridge. Check effects after a gap. | Engine pin crates/core/src/api.rs | in step | exists | Routed with: tools/conversation_upgrade.py, tools/conversation_upgrade.mjs, tools/conversation_probe.rs, scripts/patch-receipt.mjs, scripts/method-reuse.mjs, scripts/method-reuse.test.mjs, Engine pins, adapter command list, generated UI bindings and App integration tests. |
| IF-10 | MOD-04 | cross-repository | UI exports, Tauri client, testing entry, styles and fonts | Use public exports at the same pin, ship the font licence and keep replay separate from real traffic. | Engine pin packages/ui/package.json | in step | exists | Routed with: package.json, package-lock.json, scripts/bundle-check.mjs, scripts/resources.mjs, scripts/resource-check.mjs, scripts/resources.test.mjs, src-tauri/tauri.conf.json |
| IF-11 | MOD-04 | extension point | Standard layout, panel and item views | Installation of a view adds no authority. First use can precede any panel. | Engine pin packages/ui/src/ui/StandardLayout.tsx | in step | exists | Routed with: scripts/patch-receipt.mjs, scripts/method-reuse.mjs, scripts/method-reuse.test.mjs, src/App.tsx, src/history.tsx, src/study/workflow.test.tsx, scripts/return.test.mjs, scripts/workflow-receipt.mjs |
| IF-12 | MOD-04 | stored format | Project and configured workflow roots with WORKFLOW.md | Read the selected source and path in its project. A new read may differ. History by path cannot certify the earlier instructions. | Engine pin crates/core/src/workflows.rs | in step | exists | Routed with: scripts/method-reuse.mjs, scripts/method-reuse.test.mjs, src/workflows.ts, src/history.tsx, src-tauri/src/lib.rs, scripts/workflow-receipt.mjs, scripts/receipt.config.mjs, tools/workflow_receipt.py, tools/workflow_probe.rs and integration tests. |
| IF-13 | MOD-04 | cross-repository | Projects, thread reads and current selection through the public client | Upgrades retain access to App conversations from the Engine 0.5.0 adoption onward. Read through snapshots, events and the client. Never infer an earlier result from a fresh read or read private state by location. | Engine pin packages/ui/src/engine/client.ts | in step | exists | Routed with: tools/conversation_upgrade.py, tools/conversation_upgrade.mjs, tools/conversation_probe.rs, scripts/patch-receipt.mjs, scripts/method-reuse.mjs, scripts/method-reuse.test.mjs, src/main.tsx, src/connect.ts, src/agent.ts, src/history.tsx, src/study/addressing.test.tsx, scripts/return.test.mjs, scripts/workflow-receipt.mjs, tools/workflow_receipt.py, tools/workflow_probe.rs and the paired Engine pins. Private storage stays inside Engine. |
| IF-14 | MOD-05 | in-process | Offer, compare, decline or keep a separate alternative | Bind indicated subject and basis, intended use, explicit versus inferred origin, source limits, copy versus live status and optional project/thread destination. A changed or ambiguous target needs a fresh choice. Keep intervening edits. Distinguish refused, applied and unknown effects. | work/src/index.ts | free | exists | No authority to disclose or write follows. No external write is implemented. Exercise an item and a pair. Routed with: work/package.json, work/tsconfig.json, scripts/check-alternatives.mjs, scripts/check-alternatives.test.mjs |
| IF-15 | MOD-06 | in-process | Agent view lifetime and active project and thread | Expose current identity or absence to the caller, independently of the destination it chose. Hiding cannot signal Stop, cancellation, acceptance or loss of direct work. | src/agent.ts | free | exists | Routed with: src/App.tsx, src/connect.ts, src/main.tsx, src/agent.test.tsx, src/attention.test.tsx, src/entry.test.tsx and src/project-entry.test.tsx. The direct interaction need not wait for supplier availability. |
| IF-16 | MOD-06 | process | Compiled webview entry and local assets | Use only local assets and admitted connections. Include study controls only on explicit opt-in. Production output must exclude study code and entry paths. | index.html | in step | exists | Routed with: src/main.tsx, src/connect.ts, src/study/, package.json, vite.config.ts, src-tauri/tauri.conf.json |
| IF-17 | MOD-06 | in-process | User-mediated selection and return for a saved copy | Present only the part chosen through IF-14, with its limits and IF-15 destination. Present uncertainty and refusal from IF-14 unchanged. No independent targeting rule in the view. | src/study/Contribution.tsx | free | exists | Manual copying only. No file access, live endpoint or implicit dispatch. Routed with: src/study/, src/agent.ts, work/src/index.ts, scripts/check-study.mjs |
| IF-18 | MOD-07 | command line | Native entry, resource roots and environment overrides | Select the edition and harness roots, keeping application data directories distinct by build identity. No agent signs in. | src-tauri/src/lib.rs | in step | exists | Routed with: tools/conversation_upgrade.py, tools/test_native_window.py, src-tauri/build.rs, library.json, tools/native_window.py, scripts/observe-window.mjs and desktop guide. |
| IF-19 | MOD-07 | process | Host admission and shutdown | Register only the chosen adapter and plugins. Use IF-22 for host grants. No added App tools or custom commands. Distinguish connection failure from host failure. | src-tauri/src/lib.rs | in step | exists | Routed with: tools/conversation_upgrade.py, tools/test_native_window.py, src-tauri/capabilities/default.json, src-tauri/tauri.conf.json and dependency pins. Failure behaviour needs examination. |
| IF-20 | MOD-07 | stored format | Installed resource layout, icons and notices | The bundle carries the intended edition and font licence. Harnesses remain outside the bundle. Match identity and Apple silicon target to the build. | src-tauri/tauri.conf.json | in step | exists | Routed with: library.json, src-tauri/build.rs, scripts/, licenses/, src-tauri/icons/ and THIRD_PARTY_NOTICES.md at repository root. |
| IF-21 | MOD-07 | stored format | Release identity overlay | Keep release identity distinct from development. Reject an experimental bundle even if its name and version look right. | src-tauri/tauri.release.conf.json | in step | exists | Routed with: tools/conversation_upgrade.py, tools/test_native_window.py, src-tauri/tauri.conf.json, package.json, src-tauri/Cargo.toml and identity tests. |
| IF-22 | MOD-07 | process | Application grants to the main window | Apply the App capability allowlist independently of what the plugins support. A new host operation requires owner review. | src-tauri/capabilities/default.json | in step | exists | Routed with: tools/conversation_upgrade.py, tools/test_native_window.py, src-tauri/src/lib.rs, src-tauri/tauri.conf.json and generated permission inputs if present. |

The study stays out of production. A change to native selection or
grants requires the host steward and renewed allocation.

### Why these boundaries

- **One Engine revision.** MOD-04 supplies one versioned family across
  the adapter and UI. MOD-06 imports it and, in the study, MOD-05.
  Its MOD-02 edge is the convention linking featured names to supplied
  methods. Its MOD-03 edge is the webview runtime reached through the
  Engine client. Check the latter two conventions at integration. Neither is a direct
  npm import by the desktop. React and its DOM renderer are locked dependencies of
  the existing UI build. App has no separate framework API.
- **One decision about the work.** MOD-05 owns the comparison and
  refusal rules, including when an earlier selection is no longer
  applicable. It returns a checked offer or a reason to pause. An agent
  exchange requires a chosen destination. Direct work alone needs none.
  Never treat the current focus as consent. MOD-06 provides observations,
  displays the result and takes the person's decision. It does not
  perform the same check again. Other callers use the same rule.
- **One native boundary.** MOD-07 packages the result of MOD-06 and
  chooses which native operations are admitted. MOD-03 supplies the
  platform APIs. MOD-04 owns the commands and any supplier retry
  mechanism. No private Rust API is needed from the webview. PKG-04 owns
  the meaning and reach of App operations. Adding an App tool or a new
  native command would also change MOD-07 under PKG-02 stewardship and
  require new allocation and the applicable OQ-02 and OQ-03 decisions.
- **Separate construction from permission to ship.** Use an explicitly
  selected experimental frontend build. The ordinary build excludes the
  study entry, trial controls and trial package code. Check emitted modules,
  including lazy chunks, then the actual release input. A hidden button
  would be insufficient. The trial uses manually supplied material in
  memory. To use a saved copy a person brings selected content themselves.
  There is no new filesystem grant, automatic message, persistent scratchpad
  or executable import. Qualifying a product with no direct instruments
  records that absence. It cannot establish that a study surface is ready
  for distribution.
- **One-way order.** Use a private local package under `work/` with a
  narrow export and no runtime dependencies. Check the compiled file set
  and build the package in isolation without parent dependencies or
  ambient browser or Node types. A separate tsconfig inside the desktop
  alone still allows imports from installed parent packages. The check
  uses the compiler and package metadata. It needs no custom source parser.
  There is no known departure from this dependency order.

## Allocation

Only a change to product code or the definition of a product interface
is a landing. A check, a question for another owner and a disposable
caller can depend on a module without writing to it. `none` means the
work stays outside product code. Changes to the controls on those inputs
remain consequential.

| DeliverableID | Product changes | Where the work goes |
| --- | --- | --- |
| DEL-01-01 | none | Ownership and edge checker with mixed-tree fixtures |
| DEL-01-02 | none | Changed-source checker and language fixtures |
| DEL-01-03 | none | Local change router, step checker and route fixtures |
| DEL-01-04 | none | Coverage comparison, path fixtures and local command |
| DEL-01-05 | none | Focused mutation command, fixtures and timing comparison |
| DEL-01-06 | none | Headless caller, recorded-data adapter and result capture |
| DEL-01-07 | none | CI wiring, main-health rehearsal and operating instructions |
| DEL-01-08 | none | Gate regression cases and runner over the real configuration |
| DEL-01-09 | none | Entry guidance and a worked reconciliation with a regression check |
| DEL-02-01 | none | Shared pin reader, independent sample checks and dependency comparison |
| DEL-02-02 | none | Resource fixtures, staging comparisons and recovery tests |
| DEL-02-03 | none | Native readiness witness, configuration checks and failure cases |
| DEL-02-04 | none | Release comparison and witnessed control exercises |
| DEL-03-01 | defines MOD-06 (IF-15), changes MOD-06 | Agent view lifecycle, complete pending proposals, returned workflow and change displays, recorded startup tests |
| DEL-03-02 | none | Recorded turn, file and relaunch comparisons |
| DEL-03-03 | none | Recorded assignment and subagent comparisons |
| DEL-03-04 | none | Picker exercise, local supplier stand-in and history comparison |
| DEL-03-05 | none | Per-harness observation at a specific build with private evidence kept local |
| DEL-03-06 | none | Worked project method, disposable folder and discovery regression |
| DEL-04-01 | defines MOD-05 (IF-14), adds MOD-05 | Dependency-free local package, typed comparison operations and two caller tests |
| DEL-04-02 | changes MOD-06 | Development-only direct interaction, component and startup exercises |
| DEL-04-03 | defines MOD-06 (IF-17), changes MOD-06 | Local selection and comparison controls with recorded replies |
| DEL-04-04 | none | Two simulated routes, refusal cases and a decision brief for OQ-02 and OQ-03 |
| DEL-05-01 | none | Editable example, independent rule and contradictory cases |
| DEL-05-02 | none | Method, ordinary calculation and next-use comparison |
| DEL-05-03 | none | Separable control, method, rival and recovery example |
| DEL-05-04 | none | Working example, dependency account, static control case and reduced exercise |
| DEL-05-05 | none | Consent-bounded trial, selected example and observations of further use |
| DEL-06-01 | none | Contrasting groupings, evidence and consequences |
| DEL-06-02 | none | Small project fixture, query examples and a trace of decisions |
| DEL-06-03 | none | Before and after project material with a delayed receiving update |
| DEL-07-01 | none | Editable ordered cases, corrections and coverage comparisons |
| DEL-07-02 | none | Independent comparison, miss sample and time spent on false leads |
| DEL-07-03 | none | Synthetic arrival sequence, restricted examples and stop case |
| DEL-08-01 | none | Neutral invitation, comparison plan and synthetic controls |
| DEL-08-02 | none | First-use observations with any unsupported step explicit |
| DEL-08-03 | none | Decision brief with comparisons, limits, burdens and referrals |

### Contention and work outside the product

MOD-06 is the only contended module. Three deliverables from two packages
change the same entry and interaction. PKG-04 stewards the result and
examines the agent team's change against IF-15. Keep the existing client
route usable at each step.

- MOD-06 order: DEL-03-01 > DEL-04-02 > DEL-04-03.

The comparisons in DEL-03-02, DEL-03-04 and DEL-03-06 exercise the integrated
view. Corrections to the three panels stay with DEL-03-01 under AC-002
and repeat the integrated checks below. The local receiving process is
a disposable caller of the public Engine, outside the desktop build.

A declared sequence supplies a need to record between adjoining
deliverables at setup. The following shared inputs require coordination.

- **Authored checks.** DEL-02-01 owns the revision comparison. Its
  fixtures are separate from the staging examples in DEL-02-02.
  Pin and check wiring order: DEL-02-01 > DEL-01-03 > DEL-01-07.
- **Hosted configuration.** One integrator edits the workflows after
  the individual commands work. DEL-01-08 exercises the actual wiring.
  CI order: DEL-01-07 > DEL-01-08.
- **Build and dependency inputs.** Serialize any coverage and mutation
  dependencies with the new compilation root.
  Manifest order: DEL-01-04 > DEL-01-05 > DEL-04-01.
  Frontend build order: DEL-04-01 > DEL-03-01 > DEL-04-02 > DEL-04-03.
- **Generated inputs.** Regenerate locks from integrated manifests with
  their own tools. Recheck HTTPS, sources and content. Never hand-merge
  generated files. Engine supplies bindings. Route
  `src-tauri/permissions/` with IF-19 and IF-22 and compare
  `engine.toml` to the pinned generator output, capability reference
  and both command lists.
- **Captured data.** Keep the supplier recordings at the pin. The
  selected UI exports harness lifecycle, restart, assignment, subagent,
  interruption and workflow cases. Use explicitly labelled
  variations of Engine data to check client behaviour or seek new exports
  from Engine for supplier claims. Replacing a recording reopens affected
  comparisons. Keep other fixtures in their own files.
- **Project entry.** DEL-01-09 owns entry guidance on reconciliation.
  DEL-01-07 owns CI operating notes. DEL-02-04 owns qualification evidence.
  If one guide has to carry more than one change, integrate the operating
  notes first, then reconcile entry, then place qualification results.

### Checks carried across changes

1. The first `work/` file introduces MOD-05 and IF-14. Repeat DEL-01-01,
   DEL-01-02, DEL-01-03, DEL-01-04, DEL-01-05 and DEL-01-08 with a
   real file in that root. Require ownership, coverage, mutation and
   routing controls to see it. Rebuild production and check exclusion.
   If existing gates need prior repair, land the transitional check
   first, exercising both layouts without reducing coverage.
2. On every MOD-06 change the App integrator repeats DEL-01-06,
   DEL-02-03 and the existing App checks. Repeat the direct cases once
   available, and compare both builds. After the last planned change,
   establish the new results for DEL-03-02, DEL-03-03 and DEL-03-04.
   Repeat them on any subsequent relevant change. Repeat the witnessed
   DEL-03-05 result on the actual qualifying build before DEL-02-04
   can rely on it. A new pin, bootstrap or identity reopens those results.
3. A change in MOD-05 repeats both caller examples and all existing
   direct and handoff comparisons that depend on it. Recheck native
   reach, resource layout, CI paths and installed effects on the
   integrated revision after any external input changes. Follow the
   existing landing rules for overlapping high-consequence work.

### Taking a different Engine revision

Engine v0.5.0 supplies managed harnesses, per-thread routing and one
generated command family. The previous build bundled Codex. It remains
the reference for earlier thread lists. Engine v0.5.0 does not import the
earlier routing index or externally created Codex root conversations.

The owner accepted this boundary once for development. From the
[Engine 0.5.0 adoption](https://github.com/sgttomas/chirality-app/commit/c0ebd5b2f1f8a3080fd00d79a6013a29ae0577e2)
onward, upgrades must retain access to existing App conversations in the
same profiles. Before adopting a new Engine pin, run the
[Engine conversation comparison](../tools/README.md#conversation-upgrades)
under DEL-03-02. A same-version restart cannot establish compatibility.

Before integrating changes to App identity, state location or harness
configuration, verify the in-place upgrade on packaged builds under
DEL-03-05 VER-003. A standalone Engine client cannot establish which
profile the installed App opens. Resolve any lost conversation before
adoption. Repeat the installed upgrade on the release candidate under
DEL-02-04.

Recheck MOD-01, MOD-04, MOD-06 and MOD-07 together. Repeat the pin,
resource, routing, startup, client and release comparisons before
relying on each affected result. The supplier archive comparison in
DEL-02-02 applies when a supplier ships in the bundle. For this build,
verify that no harness ships and examine the managed selection through
Engine. Keep the earlier path available until its replacement is
qualified or the owner accepts an interruption. Live account and
release claims remain open until witnessed under
[H3 and B2](_Decomposition/DECOMPOSITION.md#open-issues).
