// Produce the custom frontend from source, always in a fresh, disposable workspace.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

import upstream from "../frontend/upstream.json" with { type: "json" };
import { checkWebTypes, exportHost, patchHost, root, sha } from "./assemble.mjs";
import { renderOffline } from "./offline.mjs";
import { removeDisposable, stage, verify } from "./verify.mjs";

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const revision = () => {
  assert(
    !git("status", "--porcelain", "--untracked-files=all"),
    "Commit the App changes before making a retained build or use --check",
  );
  return git("rev-parse", "HEAD");
};

const full = process.argv.includes("--full");
const [target, ...extra] = process.argv.slice(2).filter((arg) => arg !== "--full");
assert(target && !extra.length, "Use --check or specify one new output directory");
const check = target === "--check";
const output = check ? null : resolve(target);
assert(!output || !existsSync(output), "Use a new directory. Never replace a trusted folder");
const app = check ? null : revision();
const browser =
  process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
assert(
  isAbsolute(browser) && existsSync(browser),
  "Set CHROME to an installed Chromium executable",
);
const scratch = mkdtempSync(join(tmpdir(), "chirality-"));
const source = join(scratch, "source");
const home = join(scratch, "home");
mkdirSync(home);
// Pass only what the build needs. Local Vite endpoints, saved profiles,
// npm credentials and a fork's GitHub repository must not reconfigure T3.
const env = {
  PATH: process.env.PATH,
  LIBRARY_SOURCE: process.env.LIBRARY_SOURCE,
  HOME: home,
  TMPDIR: scratch,
  CI: "true",
  T3CODE_DEV_SEED: "0",
  T3CODE_HOME: join(home, "t3"),
  ELECTRON_SKIP_BINARY_DOWNLOAD: "1",
  ELECTRON_OVERRIDE_DIST_PATH: join(home, "disabled"),
  CODEX_HOME: join(home, "codex"),
  APP_VERSION: upstream.version,
  T3CODE_WEB_SOURCEMAP: "0",
  CHIRALITY_CHROME: browser,
  LANG: "en_US.UTF-8",
};
function run(cwd, executable, ...args) {
  execFileSync(executable, args, { cwd, env, stdio: "inherit" });
}

try {
  await exportHost(process.env.T3_SOURCE, source);
  const web = patchHost(source, process.env.LIBRARY_SOURCE);
  const desktop = join(source, "apps/desktop");
  // The desktop suite's global setup downloads Electron even if install
  // scripts are disabled. We only need the selection service in Node.
  rmSync(join(desktop, "scripts/ensure-electron-runtime.mjs"));
  const catalog = readFileSync(join(web, "src/chirality/catalog.json"));
  const lock = join(source, "pnpm-lock.yaml");
  const bin = (base, name) => join(base, "node_modules/.bin", name);
  // npm ci --ignore-scripts leaves the pnpm shim uninitialized. Run only
  // the platform binary already present in the reviewed dependency lock.
  const pnpm = join(
    root,
    "node_modules/@pnpm",
    "exe." + process.platform + "-" + process.arch,
    "pnpm",
  );
  run(
    source,
    pnpm,
    "--filter",
    "@t3tools/web...",
    "--filter",
    "@t3tools/monorepo",
    "--filter",
    "@t3tools/oxlint-plugin-t3code",
    ...(full ? ["--filter", "t3...", "--filter", "@t3tools/desktop..."] : []),
    "install",
    "--frozen-lockfile",
    "--ignore-scripts",
  );
  assert.equal(sha(readFileSync(lock)), upstream.pnpmLock);
  const vp = (...args) => run(web, bin(source, "vp"), ...args);
  // Use the client's local message catalogues. The standalone file uses
  // English and shares no locale loader with a desktop or network service.
  run(
    source,
    bin(source, "vp"),
    "lint",
    "-c",
    "vite.i18n-audit.config.ts",
    "apps/web/src/chirality",
    "apps/web/src/components/CommandPalette.tsx",
    "apps/web/src/components/workflows/WorkflowsPage.tsx",
    "apps/web/src/components/workflows/WorkflowDefinitionEditor.tsx",
    "apps/web/src/components/workflows/WorkflowRunFeed.tsx",
    "apps/web/src/components/workflows/WorkflowInbox.tsx",
    "apps/web/src/components/ChatView.tsx",
    "apps/web/src/components/chat/ChatComposer.tsx",
    "apps/web/src/components/chat/useComposerMenuItems.ts",
    "apps/web/src/components/sidebar/SidebarChrome.tsx",
    "apps/web/src/components/settings/ThemePreviewCircles.tsx",
    "apps/web/src/components/ui/standalone-page.tsx",
    "apps/web/src/components/onboarding/DesktopSignInStep.tsx",
    "apps/web/src/components/chat/V2LifecycleRow.tsx",
    "apps/web/src/components/chat/TimelineToolActivityIcon.tsx",
    "apps/web/src/components/Sidebar.tsx",
    "apps/web/src/components/RightPanelTabs.tsx",
    "apps/web/src/components/chat/RightPanelSurfaceContent.tsx",
    "apps/web/src/components/files/FilePreviewPanel.tsx",
    "apps/web/src/components/files/OpenXmlOfficeViewer.tsx",
    "apps/web/src/components/files/office/Spreadsheet.tsx",
    "apps/web/src/components/files/PdfViewer.tsx",
    "apps/web/src/components/files/office/WordDocument.tsx",
    "apps/web/src/components/files/office/OfficePages.tsx",
  );
  run(web, bin(web, "gt"), "generate");
  if (full) run(web, bin(web, "gt"), "generate", "--check");
  checkWebTypes(web, env);
  vp(
    "test",
    "run",
    "--project",
    "unit",
    "src/chirality",
    "src/rightPanelStore.test.ts",
    "src/components/RightPanelTabs.test.tsx",
    "src/components/workflows/",
    "src/components/files/office/",
    "src/components/files/pdfLayout.test.ts",
    "src/composerDraftStore.test.ts",
  );
  vp(
    "test",
    "run",
    "--project",
    "browser",
    "--maxWorkers=2",
    // Includes WorkflowAuthoring.browser.test.tsx and WorkflowQuote.browser.test.tsx on both routes.
    "src/chirality",
    "src/components/workflows/WorkflowInbox.browser.test.tsx",
    "src/components/Sidebar.shortcuts.browser.test.tsx",
    ...(full
      ? [
          "src/components/Sidebar.browser.test.tsx",
          "src/components/AppSidebarLayout.browser.test.tsx",
          "src/components/ChatView.browser.test.tsx",
          "src/components/chat/ComposerPendingUserInputPanel.browser.test.tsx",
          "src/components/CommandPalette.browser.test.tsx",
          "src/components/RightPanelTabs.browser.test.tsx",
          "src/components/files/AttachmentFilePreview.office.browser.test.tsx",
          "src/components/files/PdfViewer.browser.test.tsx",
          "src/components/files/office/sheet-resize.browser.test.ts",
        ]
      : []),
  );
  // T3's conversation tests. Three of them time a scroll. T3 runs them on eight
  // cores. On fewer they miss frames with the look and without it, so they run only there.
  const timed = [
    "stays at the end when a shorter question",
    "pins the live end immediately",
    "shows Scroll to end after a text selection drag",
  ];
  if (full) {
    const few = availableParallelism() < 8;
    if (few) console.log("Not run on fewer than eight cores:\n- " + timed.join("\n- "));
    vp(
      "test",
      "run",
      "--project",
      "browser",
      "src/components/chat/MessagesTimeline.browser.test.tsx",
      ...(few ? ["-t", `^(?!.*(${timed.join("|")}))`] : []),
    );
  }
  vp("build");
  run(web, process.execPath, "scripts/verify-eager-chunks.ts");
  run(web, process.execPath, "scripts/verify-built-boot.ts");

  // Both entries use one freshly derived catalogue.
  run(root, process.execPath, "methods/catalog.mjs");
  assert(
    catalog.equals(readFileSync(join(root, "frontend/desk/catalog.json"))),
    "Different skill sources",
  );
  const offline = renderOffline();
  if (app) assert.equal(revision(), app, "App revision changed during build");
  const result = output ?? join(scratch, "check");
  const revisionId = app ?? git("rev-parse", "HEAD");
  const expected = stage(
    result,
    join(web, "dist"),
    revisionId,
    offline,
    JSON.parse(catalog).notice,
  );

  if (full) {
    const server = join(source, "apps/server");
    const extend = (app, path, name) =>
      appendFileSync(
        join(app, path),
        "\n" + readFileSync(join(root, "tests", name + ".ts"), "utf8"),
      );
    const serviceTest = "src/workflows/Workflows.test.ts";
    extend(server, serviceTest, "workflow-restart");
    run(
      server,
      bin(source, "vp"),
      "test",
      "run",
      serviceTest,
      "-t",
      "a wait survives a restart|Chirality distinguishes",
    );
    const desktopTest = "src/app/DesktopCustomFrontend.test.ts";
    extend(desktop, desktopTest, "frontend-restore");
    env.CHIRALITY_ASSETS = join(result, "web");
    writeFileSync(
      join(desktop, "chirality.vite.config.mjs"),
      "export default { test: { include: [" + JSON.stringify(desktopTest) + "] } };",
    );
    run(
      desktop,
      bin(source, "vp"),
      "test",
      "run",
      "--config",
      "chirality.vite.config.mjs",
      desktopTest,
    );
    assert(!existsSync(join(desktop, "node_modules/electron/dist")), "Unexpected Electron runtime");
  }
  if (app) assert.equal(revision(), app, "App revision changed during checks");
  const verified = verify(result, upstream.version, expected);
  if (check) {
    console.log(`Exercised a disposable build (${verified.files} files). No desktop change.`);
  } else {
    console.log("App " + app + " / T3 Code " + upstream.version + " / " + upstream.commit);
    console.log(`Inventory SHA-256: ${verified.digest} (${verified.files} files)`);
    console.log(`npm run verify -- ${JSON.stringify(output)} ${verified.digest}`);
  }
} finally {
  removeDisposable(scratch);
}
