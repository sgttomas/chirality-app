import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import * as Stream from "effect/Stream";
import { ThreadId, EnvironmentId, NodeId, TurnItemId, RuntimeRequestId } from "@t3tools/contracts/baseSchemas";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import {
  DraftId,
  useComposerDraftStore,
  composerTargetKey,
  COMPOSER_DRAFT_STORAGE_KEY,
  readComposerDraftPrompt,
  queuedRunEditDraftId,
} from "../composerDraftStore";

import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { compileResolvedKeybindingsConfig } from "@t3tools/shared/keybindings";
import { readWorkflowEnvironmentIds } from "../components/workflows/useWorkflowEnvironmentIds";
import { openCommandPalette } from "../commandPaletteBus";
import { startMainAppLocationTracking } from "~/components/sidebar/mainAppLocation";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/components/workflows/WorkflowsPage";
import "./SkillPage";
import "~/index.css";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  PROJECT_ID,
  answerRpc,
  installFakeEnvironment,
  threadWithHistory,
  dispatchedCommands,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";

vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (original) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    original<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const message = "Check both captions.\n\nPreserve the source — and the spacing.";
// Exercise the public desk boundary without depending on any particular catalogue or example.
// The real DraftAction and native composer must pass just the ordinary message.
vi.mock("./SkillDesk", async () => {
  const { DraftAction } = await import("./DraftAction");
  return {
    SkillDesk: () => (
      <div className="ch-desk">
        <h1>Review message</h1>
        <DraftAction text={message} />
        <DraftAction text="/fork" />
        <DraftAction text="Check @notes.md here" />
        <DraftAction text="!run" />
        <DraftAction text="Use $review here" />
      </div>
    ),
  };
});

const composer = page.getByTestId("composer-editor");
const skills = page.getByRole("link", { name: "Skills", exact: true });
const skillsButton = page
  .getByRole("navigation", { name: "Skills and workflows" })
  .getByRole("button", { name: "Skills", exact: true });
const review = page.getByRole("button", { name: "To draft", exact: true });
const insert = page.getByRole("button", { name: "Insert in draft", exact: true });

const workflows = page.getByRole("link", { name: "Workflows", exact: true });
const desk = page.getByRole("heading", { name: "Review message" });
const newRouter = async (path: string) => {
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1440, 940);
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  return router;
};

for (const form of ["thread", "draft"] as const) {
  it("returns exact unsent text to the originating " + form, { timeout: 30000 }, async () => {
    const thread = threadWithHistory("target-" + form, 1);
    const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
    using _environment = installFakeEnvironment(form === "thread" ? [thread] : []);
    const draftId = DraftId.make("local-target");
    const store = useComposerDraftStore.getState();
    if (form === "draft")
      store.setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId, {
        threadId: thread.id,
        environmentSelection: "manual",
      });
    const target = form === "draft" ? draftId : ref;
    store.setRuntimeMode(target, "approval-required");
    const path = form === "draft" ? "/draft/" + draftId : "/" + ENVIRONMENT_ID + "/" + thread.id;
    const router = await newRouter(path);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer).toBeVisible();
    const before = [...dispatchedCommands()];
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await expect.element(desk).toBeVisible();
    await expect.element(review).toBeVisible();
    expect(review.elements()).toHaveLength(1);
    expect(router.state.location.search.env).toBe(ENVIRONMENT_ID);
    await userEvent.click(review);
    await expect.element(insert).toBeVisible();
    await expect.element(composer).toHaveTextContent("");
    expect(readComposerDraftPrompt(target)).toBe("");
    expect(router.history.location.pathname).toBe(path);
    expect(page.getByRole("region", { name: "Draft from Skills" }).element().textContent).toContain(
      form === "draft" ? "render / New thread" : "render / Thread target-thread",
    );
    await userEvent.click(insert);
    await expect.element(composer).toHaveTextContent(message.replaceAll("\n", ""));
    expect(readComposerDraftPrompt(target)).toBe(message);
    expect(store.getComposerDraft(target)?.runtimeMode).toBe("approval-required");
    expect(dispatchedCommands()).toEqual(before);
  });
}

it(
  "preserves a nonempty draft through Skills and disabled Workflows",
  { timeout: 30000 },
  async () => {
    const thread = threadWithHistory("occupied", 1);
    using _environment = installFakeEnvironment([thread], {
      settings: { workflowsEnabled: false },
    });
    const path = "/" + ENVIRONMENT_ID + "/" + thread.id;
    const router = await newRouter(path);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer).toBeVisible();
    await userEvent.click(composer);
    await userEvent.keyboard("Keep this text");
    const before = [...dispatchedCommands()];
    await userEvent.click(skillsButton);
    await expect.element(desk).toBeVisible();
    await expect.element(composer).toHaveTextContent("Keep this text");
    await userEvent.click(workflows);
    await expect.element(page.getByText("Workflows are off", { exact: true })).toBeVisible();
    expect(router.state.location.search.env).toBe(ENVIRONMENT_ID);
    await userEvent.click(skills);
    await expect.element(desk).toBeVisible();
    await userEvent.click(page.getByRole("button", { name: "Back", exact: true }).last());
    await expect.element(composer).toHaveTextContent("Keep this text");
    expect(router.history.location.pathname).toBe(path);
    expect(
      dispatchedCommands()
        .slice(before.length)
        .filter((c) => c.type !== "thread.visit"),
    ).toEqual([]);
  },
);

it(
  "keeps the selected machine even when only a different server has Workflows",
  { timeout: 30000 },
  async () => {
    const thread = threadWithHistory("labs", 1);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    using _environment = installFakeEnvironment([thread], {
      settings: { workflowsEnabled: true },
      keybindings: compileResolvedKeybindingsConfig([{ key: "mod+b", command: "sidebar.toggle" }]),
    });
    using _runs = answerRpc(WS_METHODS.workflowsSubscribe, () =>
      Stream.make({ workflows: [], runs: [], questions: [] }),
    );
    const router = await newRouter("/" + ENVIRONMENT_ID + "/" + thread.id);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer).toBeVisible();
    await userEvent.click(workflows);
    await expect.element(page.getByRole("button", { name: "Definitions" }).first()).toBeVisible();
    expect(router.state.location.search.env).toBe(ENVIRONMENT_ID);
    const away = EnvironmentId.make("second-machine");
    await router.navigate({ to: "/workflows", search: { env: away } });
    await expect.element(page.getByText("second-machine is not connected")).toBeVisible();
    await userEvent.click(skills);
    await expect.element(desk).toBeVisible();
    expect(review.query()).toBeNull();
    await userEvent.click(workflows);
    await expect.element(page.getByText("second-machine is not connected")).toBeVisible();
    expect(router.state.location.search.env).toBe(away);
    expect(page.getByRole("button", { name: "Definitions" }).query()).toBeNull();
    // The native page closed the sidebar. Reopen it and use the two sidebar entries.
    const nav = page.getByRole("navigation", { name: "Skills and workflows" });
    await userEvent.keyboard("{Control>}b{/Control}");
    await userEvent.click(nav.getByRole("link", { name: "Skills", exact: true }));
    await expect.element(desk).toBeVisible();
    expect(router.state.location.search.env).toBe(away);
    await userEvent.click(nav.getByRole("link", { name: "Workflows", exact: true }));
    await expect.element(page.getByText("second-machine is not connected")).toBeVisible();
    expect(router.state.location.search.env).toBe(away);
    // A machine ID must not be shortened even if a different server would match its prefix.
    const longId = "machine-" + "x".repeat(196);
    await router.navigate({ to: "/workflows", search: { env: longId } });
    await expect.element(page.getByText(longId + " is not connected")).toBeVisible();
    openCommandPalette({ query: "Open skills" });
    await userEvent.click(page.getByText("Open skills", { exact: true }));
    await expect.element(desk).toBeVisible();
    expect(router.state.location.search.env).toBe(longId);
    openCommandPalette({ query: "Open workflows" });
    await userEvent.click(page.getByText("Open workflows", { exact: true }));
    await expect.element(page.getByText(longId + " is not connected")).toBeVisible();
    expect(router.state.location.search.env).toBe(longId);
    expect(page.getByRole("button", { name: "Definitions" }).query()).toBeNull();
    await userEvent.click(page.getByLabelText("Environment", { exact: true }).first());
    await userEvent.click(page.getByRole("option", { name: "Render scenarios" }));
    await expect.element(page.getByRole("button", { name: "Definitions" }).first()).toBeVisible();
    expect(router.state.location.search.env).toBe(ENVIRONMENT_ID);
  },
);

it(
  "rejects a late edit and expires a proposal on a switch, even on Back",
  { timeout: 30000 },
  async () => {
    const a = threadWithHistory("first", 1);
    const b = threadWithHistory("second", 1);
    const ref = scopeThreadRef(ENVIRONMENT_ID, a.id);
    const other = scopeThreadRef(ENVIRONMENT_ID, b.id);
    const remote = scopeThreadRef(EnvironmentId.make("other-machine"), a.id);
    using _environment = installFakeEnvironment([a, b]);
    const router = await newRouter("/" + ENVIRONMENT_ID + "/" + a.id);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer).toBeVisible();
    const before = [...dispatchedCommands()];
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await userEvent.click(review);
    await expect.element(insert).toBeVisible();
    await router.navigate({ to: "/$environmentId/$threadId", params: other });
    await expect.element(composer).toBeVisible();
    expect(insert.query()).toBeNull();
    router.history.back();
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe("/" + ENVIRONMENT_ID + "/" + a.id),
    );
    await expect.element(composer).toBeVisible();
    expect(insert.query()).toBeNull();
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await userEvent.click(review);
    await expect.element(insert).toBeVisible();
    await userEvent.click(composer);
    await userEvent.keyboard("Intervening text");
    await userEvent.click(insert);
    await vi.waitFor(
      () => expect(useComposerDraftStore.getState().getComposerDraft(ref)?.reviewComments).toHaveLength(1),
      { timeout: 15_000 },
    );
    expect(readComposerDraftPrompt(ref)).toContain("Intervening text");
    expect(readComposerDraftPrompt(other)).toBe("");
    expect(readComposerDraftPrompt(remote)).toBe("");
    expect(
      dispatchedCommands()
        .slice(before.length)
        .filter((c) => c.type !== "thread.visit"),
    ).toEqual([]);
  },
);

it(
  "leaves attachment-only content intact and refuses a moved new draft",
  { timeout: 30000 },
  async () => {
    const draftId = DraftId.make("reserved");
    const store = useComposerDraftStore.getState();
    const threadId = ThreadId.make("original");
    using _environment = installFakeEnvironment([]);
    store.setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId, {
      threadId,
      environmentSelection: "manual",
    });
    const router = await newRouter("/draft/" + draftId);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer).toBeVisible();
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await expect.element(review).toBeVisible();
    const file = new File(["caption"], "notes.txt", { type: "text/plain" });
    store.addFiles(
      draftId,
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
      { appendReference: false },
    );
    expect(readComposerDraftPrompt(draftId)).toBe("");
    await userEvent.click(review);
    await userEvent.click(insert);
    await vi.waitFor(() => expect(store.getComposerDraft(draftId)?.reviewComments).toHaveLength(1), {
      timeout: 15_000,
    });
    expect(store.getComposerDraft(draftId)?.files.map((item) => item.id)).toEqual(["notes"]);
    store.removeFile(draftId, "notes");
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await expect.element(review).toBeVisible();
    store.setDraftThreadContext(draftId, {
      projectRef: scopeProjectRef(EnvironmentId.make("other-machine"), PROJECT_ID),
    });
    await userEvent.click(review);
    await vi.waitFor(() => expect(review.query()).toBeNull());
    expect(router.state.location.pathname).toBe("/workflows");
    expect(insert.query()).toBeNull();
  },
);

it(
  "accepts palette navigation with no provider and cancels before insertion",
  { timeout: 30000 },
  async () => {
    const thread = threadWithHistory("palette", 1);
    const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
    using _environment = installFakeEnvironment([thread], { providers: [] });
    const router = await newRouter("/" + ENVIRONMENT_ID + "/" + thread.id);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer).toBeVisible();
    openCommandPalette({ query: "Open skills" });
    await userEvent.click(page.getByText("Open skills", { exact: true }));
    await expect.element(desk).toBeVisible();
    await expect.element(composer).toBeVisible();
    expect(router.state.location.pathname).toBe("/" + ENVIRONMENT_ID + "/" + thread.id);
    expect(readComposerDraftPrompt(ref)).toBe("");
  },
);

it(
  "refuses a draft saved by another tab since this window last wrote it",
  { timeout: 30000 },
  async () => {
    const thread = threadWithHistory("different-tab", 1);
    const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
    using _environment = installFakeEnvironment([thread]);
    const router = await newRouter("/" + ENVIRONMENT_ID + "/" + thread.id);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer).toBeVisible();
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await userEvent.click(review);
    await expect.element(insert).toBeVisible();
    const previous = localStorage.getItem(COMPOSER_DRAFT_STORAGE_KEY);
    const saved =
      previous === null
        ? {
            version: useComposerDraftStore.persist.getOptions().version,
            state: { draftsByThreadKey: {}, draftThreadsByThreadKey: {} },
          }
        : JSON.parse(previous);
    saved.state.draftsByThreadKey[composerTargetKey(ref)] = {
      prompt: "Other window",
      attachments: [],
    };
    try {
      localStorage.setItem(COMPOSER_DRAFT_STORAGE_KEY, JSON.stringify(saved));
      await userEvent.click(insert);
      await expect
        .element(page.getByText("Draft unavailable or changed. Copy the message from Skills."))
        .toBeVisible();
      expect(readComposerDraftPrompt(ref)).toBe("");
      expect(localStorage.getItem(COMPOSER_DRAFT_STORAGE_KEY)).toContain("Other window");
    } finally {
      if (previous === null) localStorage.removeItem(COMPOSER_DRAFT_STORAGE_KEY);
      else localStorage.setItem(COMPOSER_DRAFT_STORAGE_KEY, previous);
    }
  },
);

it(
  "closes the narrow sidebar on selection and retains the return action",
  { timeout: 30000 },
  async () => {
    const thread = threadWithHistory("narrow", 1);
    using _environment = installFakeEnvironment([thread], { providers: [] });
    const path = "/" + ENVIRONMENT_ID + "/" + thread.id;
    const router = await newRouter(path);
    await page.viewport(420, 820);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    const expand = page.getByRole("button", { name: "Expand composer" });
    await expect.element(expand).toBeVisible();
    await userEvent.click(page.getByRole("button", { name: "Toggle main sidebar" }).first());
    const nav = page.getByRole("navigation", { name: "Skills and workflows" });
    await userEvent.click(nav.getByRole("button", { name: "Skills", exact: true }));
    await expect.element(desk).toBeVisible();
    await expect.element(nav).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await expect.element(expand).toBeVisible();
    await userEvent.click(expand);
    await expect.element(composer).toBeVisible();
    expect(router.history.location.pathname).toBe(path);
  },
);

for (const special of ["question", "queued edit"] as const) {
  it("does not borrow a composer held by a " + special, { timeout: 18000 }, async () => {
    const thread = threadWithHistory("claimed", 1);
    const original = thread.items[0]!;
    if (original.type !== "user_message") throw Error("Missing user input fixture");
    const time = thread.runs[0]!.requestedAt;
    const id = RuntimeRequestId.make("further-details");
    const nodeId = NodeId.make("awaiting-answer");
    const fixture =
      special === "question"
        ? {
            ...thread,
            runtimeRequests: [
              {
                id,
                nodeId,
                providerTurnId: null,
                nativeRequestRef: null,
                kind: "user_input" as const,
                status: "pending" as const,
                responseCapability: { type: "message" as const },
                createdAt: time,
                resolvedAt: null,
              },
            ],
            items: [
              ...thread.items,
              {
                id: TurnItemId.make("question"),
                threadId: thread.id,
                runId: null,
                nodeId,
                providerThreadId: null,
                providerTurnId: null,
                nativeItemRef: null,
                parentItemId: null,
                ordinal: 3,
                status: "completed" as const,
                title: null,
                startedAt: time,
                completedAt: time,
                updatedAt: time,
                type: "user_input_request" as const,
                requestId: id,
                questions: [
                  {
                    id: "basis",
                    header: "Basis",
                    question: "Which calculation applies?",
                    options: [{ label: "Revision A", description: "Earlier calculation" }],
                    multiSelect: false,
                  },
                ],
              },
            ],
          }
        : {
            ...thread,
            items: [{ ...original, inputIntent: "queued_turn" as const }],
            runs: [
              { ...thread.runs[0]!, status: "queued" as const, startedAt: null, completedAt: null },
            ],
          };
    using _environment = installFakeEnvironment([fixture]);
    const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
    const router = await newRouter("/" + ENVIRONMENT_ID + "/" + thread.id);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    if (special === "question") {
      await expect.element(page.getByText("Which calculation applies?").last()).toBeVisible();
    } else {
      await userEvent.click(page.getByRole("button", { name: "Edit queued message" }));
      // The upstream fixture has turn items but no messages projection.
      // The queue editor consequently opens on its placeholder.
      await expect.element(composer).toHaveTextContent("Queued message");
      await userEvent.click(composer);
      await userEvent.keyboard(" — an edit in progress");
    }
    const prior = readComposerDraftPrompt(ref);
    const queued = queuedRunEditDraftId(ref, thread.runs[0]!.id);
    const revision = readComposerDraftPrompt(queued);
    if (special === "queued edit") expect(revision).toContain("an edit in progress");
    const before = [...dispatchedCommands()];
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await expect.element(desk).toBeVisible();
    expect(review.query()).toBeNull();
    expect(insert.query()).toBeNull();
    expect(readComposerDraftPrompt(ref)).toBe(prior);
    expect(readComposerDraftPrompt(queued)).toBe(revision);
    expect(dispatchedCommands()).toEqual(before);
  });
}

it(
  "keeps the address if a server disables Workflows during a Skills visit",
  { timeout: 20000 },
  async () => {
    const thread = threadWithHistory("off", 1);
    using _initial = installFakeEnvironment([thread], { settings: { workflowsEnabled: true } });
    using _runs = answerRpc(WS_METHODS.workflowsSubscribe, () =>
      Stream.make({ workflows: [], runs: [], questions: [] }),
    );
    const router = await newRouter("/" + ENVIRONMENT_ID + "/" + thread.id);
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(composer).toBeVisible();
    await userEvent.click(workflows);
    await expect.element(page.getByRole("button", { name: "Definitions" }).first()).toBeVisible();
    await userEvent.click(skills);
    await expect.element(desk).toBeVisible();
    using _updated = installFakeEnvironment([thread], { settings: { workflowsEnabled: false } });
    await vi.waitFor(() => expect(readWorkflowEnvironmentIds()).not.toContain(ENVIRONMENT_ID));
    await userEvent.click(workflows);
    await expect.element(page.getByText("Workflows are off", { exact: true })).toBeVisible();
    expect(router.state.location.search.env).toBe(ENVIRONMENT_ID);
    expect(page.getByRole("button", { name: "Definitions" }).query()).toBeNull();
    expect(dispatchedCommands().filter((c) => c.type !== "thread.visit")).toEqual([]);
  },
);
