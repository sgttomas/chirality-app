# The Chirality App

The [App](../../docs/PRD.md) uses Chirality Engine for its agent workspace.
The desktop shows projects and their threads on
the left, the conversation in the centre (a composer with attachments, `@`
thread mentions, the workflow picker, harness picker, model, reasoning and
access), the side panel on the right (the thread's changes as diffs, the
workflow in use, a preview of a changed file), and first use (install or
manage harnesses, sign in, add a project folder, start). Workflows come from
the bundled Library edition and the project's own `.chirality/workflows`. The
app bundles the edition `library.json` names, whole as released (its source
archive extracted: the workflows, the tools and files they run, its licence),
and no other; the engine is given its `workflows`. `npm run library` stages it
from the archive or its extracted folder, as real files (refusing links), and
checks every file against `library.json`'s digest of the whole tree before
swapping it in. The fonts' licence (SIL OFL, with the IBM Plex copyright
notices) is bundled under `licenses/`.

Harnesses (Codex, Claude Code and Antigravity) are not bundled with the app.
They are managed by the Chirality engine in the shared user folder
(`<app-data>/Chirality/harnesses`), installed, updated and rolled back from
inside the app. Sign-in stays with each supplier.

It is built from the engine's parts (`sgttomas/chirality-engine`): the crate
`chirality-engine-tauri` and the package `@chirality/engine-ui`, both at one
engine revision named in `src-tauri/Cargo.toml` and `package.json` (a test
checks they agree). Both are fetched from GitHub over https. The engine's
generated Tauri IPC permission set (`crates/tauri/permissions/engine.toml`) is
copied into `src-tauri/permissions/engine.toml` and granted via `allow-engine`
in `src-tauri/capabilities/default.json`.

Development builds are `Chirality Dev`, version `4.0.0-dev`, with the bundle
identifier `com.chirality.app.dev`, apart from an installed Chirality's name,
preferences, data and grants. A release is `Chirality`, with the identifier
`com.chirality.app` and its version, from `src-tauri/tauri.release.conf.json`;
it replaces Chirality 3 in place.

## Upgrade note (Engine v0.5.0)

Engine `v0.5.0` replaces the pre-`v0.5.0` split thread routing with a unified
cross-harness routing index. Pre-`v0.5.0` thread index entries are not migrated
into the app's thread list, and externally created Codex root threads are
excluded; existing supplier transcripts on disk remain untouched.

## Build

```sh
npm ci
CHIRALITY_LIBRARY=<chirality-library-3.8.0-source.tar, or its extracted folder> npm run library   # once
npm run typecheck && npm test
(cd src-tauri && cargo test --locked)
npx tauri build --bundles app
npm run check-bundle   # the built bundle's Library, a workflow step run from it, no bundled Codex, and the fonts' licence
```

A release build, signed with a Developer ID Application identity from the
keychain:

```sh
APPLE_SIGNING_IDENTITY=<the identity> npx tauri build --bundles app,dmg --config src-tauri/tauri.release.conf.json
npm run check-bundle -- src-tauri/target/release/bundle/macos/Chirality.app
```

## Run

Open the built app; install and manage Codex, Claude Code or Antigravity from
first use or the Harnesses view, and sign in with each supplier you use:

```sh
"src-tauri/target/release/bundle/macos/Chirality Dev.app/Contents/MacOS/chirality-app"
```

Optional environment overrides (for development and testing):

- `CHIRALITY_CODEX_BIN`, `CHIRALITY_AGY_BIN`, `CHIRALITY_CLAUDE_BIN`: set a
  harness's `path_override` (leave unset to use managed installs).
- `CHIRALITY_STATE_DIR`: override the engine's `state_dir`.
- `CHIRALITY_HARNESSES_DIR`: override the engine's shared `managed_dir`. Note:
  `CHIRALITY_STATE_DIR` and `CHIRALITY_HARNESSES_DIR` do not isolate supplier
  homes (use a scratch `CODEX_HOME` for Codex tests).
- `CHIRALITY_WORKFLOW_ROOTS` (`:`-separated): replace the bundled Library.

`npm run dev` runs the interface in a browser on a scripted engine
(`?scene=firstUse|empty|running|approval|question|diff|fork|home`).

## Moving the engine pin

Change the revision in `src-tauri/Cargo.toml` and `package.json`, then
`npm install` and `cargo update -p chirality-engine-tauri` (in `src-tauri`),
and refresh `src-tauri/permissions/engine.toml` from the pinned engine's
`crates/tauri/permissions/engine.toml`. npm writes the engine's `resolved` line
in `package-lock.json` as `git+ssh`; put it back to `git+https` (the pin test
and safety scan fail until it is).
