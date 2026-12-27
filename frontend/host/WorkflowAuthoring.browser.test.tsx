import {
  scopeProjectRef,
  scopedThreadKey,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { createMemoryHistory } from "@tanstack/react-router";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import { openCommandPalette } from "~/commandPaletteBus";
import "~/components/ChatView";
import "~/components/workflows/WorkflowsPage";
import { startMainAppLocationTracking } from "~/components/sidebar/mainAppLocation";
import { DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import "~/index.css";
import { useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import "./SkillPage";
import "./SkillPanel";
import catalog from "./catalog.json";
import {
  ENVIRONMENT_ID,
  PROJECT_ID,
  answerRpc,
  dispatchedCommands,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";

// Only the transport is substituted. Use the host router, composer, panel and real Library.
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (original) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    original<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const composer = page.getByTestId("composer-editor");
const button = (name: string) => page.getByRole("button", { name, exact: true });
const workflows = page.getByRole("link", { name: "Workflows", exact: true });
const action = "Develop a workflow";
const method = catalog.methods.find((m) => m.name === "create-workflow")!;
const wait = { timeout: 15_000 };

async function newRouter(path: string) {
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1440, 900);
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  return router;
}

function observeServer() {
  const calls: string[] = [];
  const handlers = [
    answerRpc(WS_METHODS.workflowsSubscribe, () =>
      Stream.make({ workflows: [], runs: [], questions: [] }),
    ),
    answerRpc(WS_METHODS.workflowsGetDefinition, () =>
      Effect.succeed({
        directory: "/example",
        single: false,
        files: [],
        problems: [],
        problem: null,
        revision: 1,
      }),
    ),
    // This host has no separate start RPC. Also check every orchestration command below.
    ...[
      WS_METHODS.serverUpdateSettings,
      WS_METHODS.workflowsSaveDefinition,
      WS_METHODS.workflowsDeleteDefinition,
      WS_METHODS.workflowsAnswer,
      WS_METHODS.workflowsResume,
      WS_METHODS.workflowsCancel,
    ].map((method) =>
      answerRpc(method, () => {
        calls.push(method);
        return Effect.never;
      }),
    ),
  ];
  return {
    check() {
      expect(calls).toEqual([]);
      expect(dispatchedCommands().filter((command) => command.type !== "thread.visit")).toEqual([]);
    },
    [Symbol.dispose]() {
      for (const handler of handlers) handler[Symbol.dispose]();
    },
  };
}

async function checkReader(panel: boolean) {
  await expect
    .element(page.getByRole("heading", { name: "Create workflow", exact: true }), wait)
    .toBeVisible();
  expect(document.querySelector(".ch-desk")?.classList.contains("ch-panel")).toBe(panel);
  expect(document.querySelector(".back-line .mono")?.textContent).toBe(method.source);
  await expect.element(button("Read")).toHaveAttribute("aria-pressed", "true");
  expect(document.querySelector(".ch-reader select")).toHaveValue("SKILL.md");
  await userEvent.click(button("Show source"));
  expect(document.querySelector(".ch-reader pre")?.textContent).toBe(method.files["SKILL.md"]);
  await userEvent.click(button("Formatted text"));
}

for (const workflowsEnabled of [false, true]) {
  const labs = workflowsEnabled ? "on" : "off";
  for (const form of ["thread", "draft"] as const) {
    it(
      `returns from Workflows with Labs ${labs} to the exact ${form} before adding`,
      { timeout: 45_000 },
      async () => {
        const thread = threadWithHistory(`author-${form}-${labs}`, 1);
        const other = threadWithHistory(`other-${form}-${labs}`, 1);
        using _env = installFakeEnvironment(form === "thread" ? [other, thread] : [other], {
          settings: { workflowsEnabled },
        });
        using server = observeServer();
        const store = useComposerDraftStore.getState();
        const draftId = DraftId.make("author-draft-" + labs);
        const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
        const otherRef = scopeThreadRef(ENVIRONMENT_ID, other.id);
        store.setPrompt(otherRef, "Leave this alone");
        if (form === "draft") {
          store.setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId, {
            threadId: thread.id,
            environmentSelection: "manual",
          });
        }
        const target = form === "draft" ? draftId : ref;
        const path =
          form === "draft" ? "/draft/" + draftId : "/" + ENVIRONMENT_ID + "/" + thread.id;
        const router = await newRouter(path);
        using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
        await using _app = await render(<AppRoot router={router} />, { router: false });
        await expect.element(composer, wait).toBeVisible();
        await userEvent.click(composer);
        await userEvent.keyboard("Keep my question");
        const file = new File(["notes"], "notes.txt", { type: "text/plain" });
        store.addFiles(
          target,
          [
            {
              type: "file",
              id: "notes",
              name: file.name,
              mimeType: file.type,
              sizeBytes: file.size,
              file,
            },
          ],
          { appendReference: true },
        );
        const draft = () => store.getComposerDraft(target)!;
        const before = draft().prompt;
        expect(before).toContain("Keep my question");
        await userEvent.click(workflows);
        if (workflowsEnabled) {
          await expect.element(page.getByTitle("Render scenarios").first(), wait).toBeVisible();
          if (form === "draft") {
            await userEvent.click(button("Definitions").first());
            await expect.element(page.getByRole("heading", { name: "Definitions" })).toBeVisible();
          }
        } else {
          await expect
            .element(page.getByText("Workflows are off", { exact: true }), wait)
            .toBeVisible();
        }
        await userEvent.click(button(action));
        await checkReader(true);
        expect(router.history.location.pathname).toBe(path);
        await expect.element(composer).toBeVisible();
        expect(composer.element().textContent).toContain("Keep my question");
        expect(composer.element().textContent).toContain(file.name);
        expect(draft().prompt).toBe(before);
        expect(draft().files[0]?.file).toBe(file);
        expect(draft().reviewComments).toHaveLength(0);
        await userEvent.click(button("Add to message"));
        await expect.element(button("Remove from message"), wait).toBeVisible();
        expect(draft().prompt.startsWith(before)).toBe(true);
        expect(draft().files[0]?.file).toBe(file);
        expect(draft().reviewComments).toMatchObject([
          {
            filePath: "create-workflow.md",
            diff: method.files["SKILL.md"],
          },
        ]);
        expect(store.getComposerDraft(otherRef)?.prompt).toBe("Leave this alone");
        server.check();
      },
    );
  }

  it(`opens the full reader without an origin with Labs ${labs}`, { timeout: 30_000 }, async () => {
    using _env = installFakeEnvironment([], { settings: { workflowsEnabled } });
    using server = observeServer();
    const router = await newRouter("/workflows?env=" + ENVIRONMENT_ID);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    if (workflowsEnabled) {
      await page.viewport(420, 820);
      await expect.element(button("Definitions").first(), wait).toBeVisible();
      const label = page.getByTitle("Render scenarios").first();
      await expect.element(label).toBeVisible();
      expect(label.element().textContent).toContain("Workflow server Render scenarios");
      expect(label.element().scrollWidth).toBeLessThanOrEqual(label.element().clientWidth);
      await expect.element(page.getByRole("heading", { name: "Workflows" })).toBeVisible();
    } else
      await expect
        .element(page.getByText("Workflows are off", { exact: true }), wait)
        .toBeVisible();
    await userEvent.click(button(action));
    await checkReader(false);
    expect(router.state.location.search).toMatchObject({ skills: true, env: ENVIRONMENT_ID });
    expect(button("To draft").query()).toBeNull();
    server.check();
  });
}

it(
  "opens the supplied entry from the palette over a local namesake",
  { timeout: 30_000 },
  async () => {
    const thread = threadWithHistory("author-palette", 1);
    using _env = installFakeEnvironment([thread], {
      providers: [],
      settings: { workflowsEnabled: false },
    });
    using server = observeServer();
    const path = "/" + ENVIRONMENT_ID + "/" + thread.id;
    const router = await newRouter(path);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer, wait).toBeVisible();
    openCommandPalette({ query: action });
    await userEvent.click(page.getByText(action, { exact: true }));
    await checkReader(true);
    expect(router.history.location.pathname).toBe(path);
    await userEvent.upload(
      page.getByLabelText("Open a skill file", { exact: true }),
      new File(["---\nname: create-workflow\n---\nPrivate namesake"], "local.md", {
        type: "text/markdown",
      }),
    );
    await expect.element(page.getByText(/Private namesake/)).toBeVisible();
    openCommandPalette({ query: action });
    await userEvent.click(page.getByText(action, { exact: true }));
    await checkReader(true);
    expect(router.history.location.pathname).toBe(path);
    await expect.element(button("Add to message")).toBeVisible();
    server.check();
  },
);

it(
  "keeps an away server through the full reader with a reachable primary",
  { timeout: 30_000 },
  async () => {
    const thread = threadWithHistory("reachable", 1);
    using _env = installFakeEnvironment([thread], { settings: { workflowsEnabled: true } });
    using server = observeServer();
    const env = "away-" + "x".repeat(210);
    const router = await newRouter("/" + ENVIRONMENT_ID + "/" + thread.id);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer, wait).toBeVisible();
    await userEvent.click(workflows);
    await expect.element(button("Definitions").first(), wait).toBeVisible();
    await router.navigate({ to: "/workflows", search: { env } });
    const away = page.getByText(env + " is not connected");
    await expect.element(away, wait).toBeVisible();
    await expect.element(page.getByLabelText("Environment", { exact: true }).first()).toBeVisible();
    await userEvent.click(button(action));
    await checkReader(false);
    expect(router.state.location.search).toMatchObject({ skills: true, env });
    await userEvent.click(workflows);
    await expect.element(away).toBeVisible();
    expect(button("Definitions").query()).toBeNull();
    server.check();
  },
);

it(
  "refuses a draft moved to a different environment during the visit",
  { timeout: 30_000 },
  async () => {
    using _env = installFakeEnvironment([], { settings: { workflowsEnabled: false } });
    using server = observeServer();
    const draftId = DraftId.make("moved-author");
    const store = useComposerDraftStore.getState();
    store.setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId, {
      threadId: threadWithHistory("moved", 1).id,
      environmentSelection: "manual",
    });
    const router = await newRouter("/draft/" + draftId);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer, wait).toBeVisible();
    await userEvent.click(workflows);
    await expect.element(button(action)).toBeVisible();
    store.setDraftThreadContext(draftId, {
      projectRef: scopeProjectRef(EnvironmentId.make("different-machine"), PROJECT_ID),
    });
    await userEvent.click(button(action));
    await checkReader(false);
    expect(router.state.location.search).toMatchObject({ skills: true, env: ENVIRONMENT_ID });
    expect(button("To draft").query()).toBeNull();
    server.check();
  },
);

it(
  "uses the full reader from an unreachable thread without opening its panel",
  { timeout: 30_000 },
  async () => {
    using _env = installFakeEnvironment([], { settings: { workflowsEnabled: true } });
    using server = observeServer();
    const env = EnvironmentId.make("away-env");
    const ref = scopeThreadRef(env, ThreadId.make("orphan"));
    const router = await newRouter("/" + env + "/" + ref.threadId);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(page.getByText("Thread unavailable", { exact: true }), wait).toBeVisible();
    const panel = () => useRightPanelStore.getState().byThreadKey[scopedThreadKey(ref)];
    expect(panel()).toBeUndefined();
    openCommandPalette({ query: action });
    await userEvent.click(page.getByText(action, { exact: true }));
    await checkReader(false);
    expect(router.state.location.search).toMatchObject({ skills: true, env });
    expect(panel()).toBeUndefined();
    expect(button("To draft").query()).toBeNull();
    server.check();
  },
);

it(
  "recovers when a draft moves during the unsaved definition confirmation",
  { timeout: 45_000 },
  async () => {
    using _env = installFakeEnvironment([], { settings: { workflowsEnabled: true } });
    using server = observeServer();
    const draftId = DraftId.make("author-in-flight");
    const store = useComposerDraftStore.getState();
    const threadId = ThreadId.make("waiting-author");
    store.setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId, {
      threadId,
      environmentSelection: "manual",
    });
    const router = await newRouter("/draft/" + draftId);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer, wait).toBeVisible();
    await userEvent.click(composer);
    await userEvent.keyboard("Keep this unsent");
    await userEvent.click(workflows);
    await userEvent.click(button("Definitions").first());
    await userEvent.click(button("New file"));
    await page.getByLabelText("File name", { exact: true }).fill("scratch.ts");
    await userEvent.click(button("Create"));
    await expect.element(page.getByText("Unsaved changes", { exact: true }), wait).toBeVisible();

    const dialog = page.getByRole("alertdialog", { name: "Leave without saving?" });
    await userEvent.click(button(action));
    await expect.element(dialog).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await expect.element(dialog).not.toBeInTheDocument();
    expect(router.state.location.search.file).toBe("scratch.ts");
    await userEvent.click(button(action));
    await expect.element(dialog).toBeVisible();
    const moved = EnvironmentId.make("moved-during-confirmation");
    store.setDraftThreadContext(draftId, { projectRef: scopeProjectRef(moved, PROJECT_ID) });
    await userEvent.click(dialog.getByRole("button", { name: "Confirm" }));
    await checkReader(false);
    expect(router.state.location.search).toMatchObject({ skills: true, env: ENVIRONMENT_ID });
    expect(store.getDraftSession(draftId)?.environmentId).toBe(moved);
    expect(store.getComposerDraft(draftId)?.prompt).toBe("Keep this unsent");
    expect(store.getComposerDraft(draftId)?.reviewComments).toHaveLength(0);
    expect(button("To draft").query()).toBeNull();
    server.check();
  },
);

for (const env of [ENVIRONMENT_ID, "unlisted-workflow-server"]) {
  it(
    `identifies ${env} after a round trip with no enabled servers`,
    { timeout: 30_000 },
    async () => {
      using _env = installFakeEnvironment([], { settings: { workflowsEnabled: false } });
      using server = observeServer();
      const router = await newRouter("/workflows?env=" + env);
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
      await using _app = await render(<AppRoot router={router} />, { router: false });
      const status = page.getByText(
        env === ENVIRONMENT_ID ? "Workflows are off" : env + " is not connected",
        { exact: true },
      );
      await expect.element(status, wait).toBeVisible();
      await userEvent.click(button(action));
      await checkReader(false);
      expect(router.state.location.search).toMatchObject({ skills: true, env });
      await userEvent.click(workflows);
      await expect.element(status, wait).toBeVisible();
      expect(router.state.location.search.env).toBe(env);
      const name = env === ENVIRONMENT_ID ? "Render scenarios" : env;
      const header = button(action).element().closest("header")!;
      expect(header.textContent).toContain("Workflow server " + name);
      expect(header.querySelector('[title="' + name + '"]')).toBeVisible();
      expect(button("Definitions").query()).toBeNull();
      server.check();
    },
  );
}
