# Security Threat Model

This document records the assets, trust boundaries, concrete threats, controls and unresolved risks for `sgttomas/chirality-app`. It guides authors, independent reviewers (`conduct-independent-review`) and owner decisions on security-sensitive changes. Security policy, host trust selection, review rules and release sign-off remain reserved to the owner (see `AGENTS.md`).

## Scope and Assets

`chirality-app` builds two client artifacts from pinned upstream sources:

1. **Direct HTML desk (`dist/Chirality.html`)** — a single-file browser interface (`MOD-10`, `MOD-11`, `MOD-13`) that embeds read-only Library methods and notices and runs locally without a server or agent session.
2. **Custom T3 Code web frontend** — a patched `@t3tools/web` client (`MOD-12`, `MOD-14`, `MOD-15`, `MOD-16`) loaded into a locally installed T3 Code desktop host through **View -> Use Custom Frontend...** (`IF-24`).

Assets to protect:

- **Host desktop integrity:** preventing untrusted or tampered web code from running inside the T3 Code desktop shell, which holds access to the user's local agents, workspaces and provider credentials.
- **Draft and conversation integrity:** preventing unintended sends, silent retargeting, hidden prompt injection, truncation or overwriting of user drafts when quoting skills, workbook cells or document passages (`IF-30`, `IF-31`, `IF-34`, `IF-36`).
- **Local file privacy:** keeping private user files, spreadsheets, PDFs, Word documents and credentials strictly local and out of tracked files, CI logs or unrequested outbound traffic.
- **Supply-chain integrity:** ensuring pinned Library and T3 Code revisions, npm dependencies and generated build inventories match reviewed sources without executing untrusted install scripts.

## Trust Boundaries

| Boundary | Trusted side | Untrusted / external side | Governing contract |
|---|---|---|---|
| **Upstream acquisition** | Pinned commit hashes in `methods/library.json`, `frontend/upstream.json` and `package-lock.json` | Remote registries, Git remotes, npm lifecycle hooks | `npm ci --ignore-scripts`, integrity hashes verified by `.github/scripts/verify-project.mjs`, pinned source acquisition in `tools/inputs.mjs` |
| **Desktop frontend trust (`IF-24`)** | Owner-verified build folder checked with `tools/verify.mjs` against a separately retained `inventory.json` SHA-256 | Any writable directory on disk after trust is granted; modified desktop `.app` bundles | Never build in place; verify bundle identifier, exact T3 version, file inventory and permissions before selecting **Trust and Use** |
| **Composer transfer (`IF-30`, `IF-31`, `IF-34`, `IF-36`)** | Explicit user click after live identity, session and baseline checks | Untrusted document text, spreadsheet formulas/values, PDF/Word selections, unclosed code fences | Skills, workbook cells/changes and document passages insert as removable quotes; prepared briefs enter an empty unsent draft as plain editable text and a started draft as a removable quote; size caps (`32,000` quote / `120,000` expanded); no auto-send, no file write, no silent retargeting |
| **Direct HTML desk (`IF-32`)** | Local browser sandbox, user-chosen file/clipboard operations | Opened local files and pasted text | No server, no agent turn execution, no persistence across reload |
| **Repository & CI** | Checked revisions, step warrants (`DEL-11-02`), safety scans | PR branches, runner environment, unreviewed files | `.github/scripts/safety-scan.mjs`, `persist-credentials: false`, least-privilege `contents: read` on harness jobs |

## Threats and Controls

### 1. Post-trust frontend directory tampering (`IF-24`)
- **Threat:** T3 Code reloads a trusted custom frontend directory without a second confirmation. A local process, administrator or accidental rebuild into the same directory can substitute modified JavaScript after the owner clicked **Trust and Use**.
- **Controls:** `tools/README.md` requires building every revision at a new location and verifying the separately retained `inventory.json` SHA-256 via `npm run verify -- "<build-dir>" <DIGEST>` before trusting. `tools/verify.mjs` checks the installed `.app` bundle identifier (`com.t3tools.t3code`), exact T3 version, notices, `inventory.json` file paths and content SHA-256s, single-link non-writable permissions (`mode & 0o222 === 0`, `nlink === 1`), and absence of `.map` files. Separately, `methods/catalog.mjs` verifies the pinned Library release digest (file names, contents and owner execute bits) against `methods/library.json`.
- **Residual risk:** Verification checks integrity against the retained digest, not cryptographic code signing; OS-level write access to the chosen directory remains outside the app's control.

### 2. Dependency and build-time code execution
- **Threat:** Malicious or floating npm packages executing arbitrary code during install or silently substituting an Electron runtime.
- **Controls:** `.github/scripts/verify-project.mjs` enforces exact version pinning (no floating ranges), HTTPS `registry.npmjs.org` URLs and SRI integrity hashes for every lockfile entry. CI installs with `npm ci --ignore-scripts --no-audit --no-fund`. `tools/frontend.mjs` removes `ensure-electron-runtime.mjs` and asserts no `electron/dist` binary is downloaded or present.

### 3. Prompt or markdown injection via quoted workbook/document passages
- **Threat:** Adversarial content inside a PDF, Word file or spreadsheet breaks out of a quoted block, injects unclosed code fences, silently inflates message size or triggers a send to the wrong conversation.
- **Controls:** `IF-31` rechecks conversation identity, session and persisted draft baseline before writing; refuses oversize, busy, ambiguous or conflicting drafts without truncation; and never starts a turn. `IF-36` drops invisible soft hyphens and refuses unclosed code blocks, uncertain ends or unreadable pages plainly with nothing added. `IF-34` keeps entered vs. recalculated spreadsheet values distinct and refuses partially read workbooks.

### 4. Credential or private-data leakage in repository or CI
- **Threat:** Local sessions, provider tokens, `.env` files or private working documents committed to a public repository (`sgttomas/chirality-app`) or printed in CI logs.
- **Controls:** `.github/scripts/safety-scan.mjs` scans tracked files before dependency installation for forbidden files, credential patterns and conflict markers. Workflows run with `persist-credentials: false` and isolated `CODEX_HOME`.

### 5. Host version drift
- **Threat:** Loading patches written for one pinned T3 Code release into an upgraded desktop binary breaks DOM anchors, state invariants or security assumptions.
- **Controls:** `frontend/upstream.json` pins the exact T3 tag and commit; `tools/verify.mjs` refuses mismatched desktop `.app` versions; `IF-35` ensures renamed host marks fail gracefully without hiding controls or states.

## Review Checklist for Security-Sensitive Changes

Any PR touching `tools/inputs.mjs`, `tools/assemble.mjs`, `tools/frontend.mjs`, `tools/verify.mjs`, `tools/offline.mjs`, `methods/catalog.mjs`, `frontend/host/*`, `frontend/workbook/*`, `frontend/document/*`, `package-lock.json`, `frontend/upstream.json`, `methods/library.json` or `.github/` requires:

1. Explicit verification that no control above is weakened and no new install hook, network call or unpinned input is introduced.
2. Independent review running the decisive negative control at the reviewed HEAD.
3. Owner review whenever trust boundaries, host selection rules, security policy or verification rules change (`AGENTS.md`).
