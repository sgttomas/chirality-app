import { formatInlineContextReference } from "@t3tools/client-runtime/composer-editor/inline-context-references";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { NodeId, RuntimeRequestId, ThreadId, TurnItemId } from "@t3tools/contracts/baseSchemas";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { projectComposerContextForProvider } from "@t3tools/shared/composerContextReferences";
import { createMemoryHistory } from "@tanstack/react-router";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/components/workflows/WorkflowsPage";
import "./SkillPanel";
import "./SkillPage";
import "~/index.css";
import { startMainAppLocationTracking } from "~/components/sidebar/mainAppLocation";
import {
  COMPOSER_DRAFT_STORAGE_KEY,
  composerTargetKey,
  queuedRunEditDraftId,
  readComposerDraftPrompt,
  useComposerDraftStore,
} from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { buildMessageContext, reviewCommentContextReference } from "~/lib/composerContextRecords";
import { getRouter } from "~/router";
import { closeThreadPopout, openThreadPopout, threadPopoutWindow } from "~/threadPopoutStore";
import { buildSkillReviewComment } from "./transfer";
import catalog from "./catalog.json";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";

const WAIT = { timeout: 15_000 };
const see = (target: Parameters<typeof expect.element>[0]) => expect.element(target, WAIT);

vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (original) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    original<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const composer = page.getByTestId("composer-editor");
const sidebarSkillsButton = () =>
  page
    .getByRole("navigation", { name: "Skills and workflows" })
    .getByRole("button", { name: "Skills", exact: true });

async function openThread(id: string) {
  localStorage.removeItem("t3code:preview-panel-width");
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1440, 900);
  const thread = threadWithHistory(id, 1);
  const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
  const environment = installFakeEnvironment([thread]);
  const path = `/${ENVIRONMENT_ID}/${thread.id}`;
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  return { environment, thread, ref, path, router };
}

function attachNotes(target: ReturnType<typeof scopeThreadRef>, name = "notes.txt") {
  const file = new File(["pump notes"], name, { type: "text/plain" });
  useComposerDraftStore.getState().addFiles(
    target,
    [
      {
        type: "file",
        id: "att-" + name,
        name: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        file,
      },
    ],
    { appendReference: true },
  );
  return file;
}

const instrumentSkill = catalog.methods.find((m) => m.name === "develop-an-instrument")!;

it(
  "adds a prepared brief as plain text in an empty draft and as a removable quote in a started draft",
  { timeout: 60_000 },
  async () => {
    // Empty draft -> plain editable text.
    {
      const app = await openThread("panel-brief-empty");
      using _env = app.environment;
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
      await using _app = await render(<AppRoot router={app.router} />, { router: false });
      await see(composer).toBeVisible();
      await userEvent.click(sidebarSkillsButton());
      await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
      await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
      await userEvent.click(page.getByRole("button", { name: "Brief", exact: true }));
      await page.getByLabelText("Your steering", { exact: true }).fill("Focus on assumptions.");
      const briefText = document.querySelector(".ch-preview pre")?.textContent ?? "";
      expect(briefText).toContain("Focus on assumptions.");

      const addBrief = page.getByRole("button", { name: "Add brief to message", exact: true });
      const removeButton = page.getByRole("button", { name: "Remove from message", exact: true });
      await see(addBrief).toBeVisible();
      await userEvent.click(addBrief);
      await see(removeButton).toBeVisible();

      const draft = useComposerDraftStore.getState().getComposerDraft(app.ref);
      expect(draft?.reviewComments ?? []).toHaveLength(0);
      expect(readComposerDraftPrompt(app.ref)).toBe(briefText);

      await userEvent.click(removeButton);
      await see(addBrief).toBeVisible();
      expect(readComposerDraftPrompt(app.ref)).toBe("");
      expect(composer.element().textContent?.trim() ?? "").toBe("");

      // Editing an inserted plain-text brief stops showing Remove from message.
      await userEvent.click(addBrief);
      await see(removeButton).toBeVisible();
      await userEvent.click(composer);
      await userEvent.keyboard("{Control>}{End}{/Control} Extra note");
      await see(addBrief).toBeVisible();
    }

    // Started draft with words and attachment -> removable quote leaving both intact.
    {
      const app = await openThread("panel-brief-started");
      using _env = app.environment;
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
      await using _app = await render(<AppRoot router={app.router} />, { router: false });
      await see(composer).toBeVisible();
      attachNotes(app.ref);
      await userEvent.click(composer);
      await userEvent.keyboard("{Control>}{End}{/Control}Keep this draft. ");
      await userEvent.click(sidebarSkillsButton());
      await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
      await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
      await userEvent.click(page.getByRole("button", { name: "Brief", exact: true }));
      await page.getByLabelText("Your steering", { exact: true }).fill("Focus on assumptions.");
      const briefText = document.querySelector(".ch-preview pre")?.textContent ?? "";

      const addBrief = page.getByRole("button", { name: "Add brief to message", exact: true });
      const removeButton = page.getByRole("button", { name: "Remove from message", exact: true });
      await userEvent.click(addBrief);
      await see(removeButton).toBeVisible();

      const draft = () => useComposerDraftStore.getState().getComposerDraft(app.ref);
      expect(draft()?.reviewComments).toHaveLength(1);
      expect(draft()!.reviewComments[0]).toMatchObject({
        filePath: "skill-brief.md",
        text: "Prepared brief chosen by the user.",
        diff: briefText,
      });
      expect(readComposerDraftPrompt(app.ref)).toContain("Keep this draft.");
      expect(draft()!.files.map((item) => item.name)).toEqual(["notes.txt"]);

      await userEvent.click(removeButton);
      await see(addBrief).toBeVisible();
      expect(draft()?.reviewComments ?? []).toHaveLength(0);
      expect(readComposerDraftPrompt(app.ref)).toContain("Keep this draft.");
      expect(draft()!.files.map((item) => item.name)).toEqual(["notes.txt"]);
    }
  },
);

it(
  "counts attachments against T3's 120,000-character expanded message limit",
  { timeout: 60_000 },
  async () => {
    const app = await openThread("panel-attach-limit");
    using _env = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    attachNotes(app.ref, "notes.txt");
    const store = useComposerDraftStore.getState();
    const basePrompt = store.getComposerDraft(app.ref)?.prompt ?? "";
    const comment = buildSkillReviewComment({
      text: instrumentSkill.files["SKILL.md"]!,
      skill: {
        name: instrumentSkill.name,
        label: "Develop an instrument",
        source: "Library 5.4.0",
        path: "skills/develop-an-instrument/SKILL.md",
        edited: false,
        edition: "Library 5.4.0",
        commit: "f07ba047d05c061531b3fb4cf20a43d592a39fdc",
        libraryName: instrumentSkill.name,
      },
    });
    const draftWithFile = store.getComposerDraft(app.ref)!;
    const refMarker = formatInlineContextReference(reviewCommentContextReference(comment));
    const nextPrompt = basePrompt.length > 0 ? `${basePrompt}\n${refMarker}` : refMarker;
    const withoutAttachment = projectComposerContextForProvider({
      text: nextPrompt,
      records: buildMessageContext({
        terminalContexts: [],
        reviewComments: [comment],
        previewAnnotations: [],
      })!.records,
    }).length;
    const withAttachment = projectComposerContextForProvider({
      text: nextPrompt,
      records: buildMessageContext({
        terminalContexts: [],
        reviewComments: [comment],
        previewAnnotations: [],
        attachments: draftWithFile.files.map((attachment) => ({
          attachment,
          attachmentId: attachment.id,
        })),
      })!.records,
    }).length;
    const padLength = 120_000 - withoutAttachment - 10;
    expect(withoutAttachment + padLength).toBeLessThanOrEqual(120_000);
    expect(withAttachment + padLength).toBeGreaterThan(120_000);
    store.setPrompt(app.ref, "x".repeat(padLength) + basePrompt);

    await userEvent.click(sidebarSkillsButton());
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    await see(page.getByRole("alert")).toHaveTextContent(
      "Adding this would exceed T3’s message limit. Copy it instead.",
    );
    expect(store.getComposerDraft(app.ref)?.reviewComments ?? []).toHaveLength(0);
    expect(page.getByRole("button", { name: "Copy skill", exact: true }).element()).toBeEnabled();
  },
);

it(
  "shows a visible error dismiss button at first panel width and handles / inside a pop-out window",
  { timeout: 60_000 },
  async () => {
    const app = await openThread("panel-controls");
    using _env = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(sidebarSkillsButton());

    // Invalid file upload shows a visible Dismiss file error button inside the narrow panel.
    await userEvent.upload(
      page.getByLabelText("Open a skill file", { exact: true }),
      new File(["not markdown"], "bad.txt", { type: "text/plain" }),
    );
    const dismiss = page.getByRole("button", { name: "Dismiss file error", exact: true });
    await see(dismiss).toBeVisible();
    const rect = dismiss.element().getBoundingClientRect();
    expect(rect.width).toBeGreaterThan(0);
    expect(rect.height).toBeGreaterThan(0);
    await userEvent.click(dismiss);
    await expect.element(dismiss).not.toBeInTheDocument();

    // Oversize skill (> 32,000 chars) refuses plainly without truncating and leaves Copy enabled.
    const oversize = "# Too big\n" + "a".repeat(33_000);
    await userEvent.upload(
      page.getByLabelText("Open a skill file", { exact: true }),
      new File([oversize], "oversize.md", { type: "text/markdown" }),
    );
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    await see(page.getByRole("alert")).toHaveTextContent(
      `Too long to add to the message (${oversize.length} characters; limit 32000). Copy it instead.`,
    );
    expect(page.getByRole("button", { name: "Copy skill", exact: true }).element()).toBeEnabled();
    expect(useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? []).toHaveLength(0);

    // Real T3 pop-out window adds to its own draft and focuses search on "/".
    const alternate = threadWithHistory("panel-popout-alt", 1);
    const altRef = scopeThreadRef(ENVIRONMENT_ID, alternate.id);
    _env[Symbol.dispose]();
    using _popEnv = installFakeEnvironment([app.thread, alternate]);
    const popRouter = getRouter(createMemoryHistory({ initialEntries: [app.path] }));
    await popRouter.load();
    using _popHistory = { [Symbol.dispose]: startMainAppLocationTracking(popRouter) };
    await _app[Symbol.asyncDispose]();
    await using _popApp = await render(<AppRoot router={popRouter} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(composer);
    await userEvent.keyboard("Pop out message");
    await userEvent.click(sidebarSkillsButton());
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    expect(await openThreadPopout(app.ref, () => import("~/components/threadPopoutChat"))).toBe(
      true,
    );
    try {
      const pop = threadPopoutWindow(app.ref)!;
      const popDoc = pop.document;
      await popRouter.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: ENVIRONMENT_ID, threadId: ThreadId.make(alternate.id) },
      });
      await see(composer).toBeVisible();
      const control = await vi.waitFor(
        () => {
          const element = popDoc.querySelector<HTMLButtonElement>(".ch-panel-offer button");
          expect(element).toBeTruthy();
          return element!;
        },
        { timeout: 10_000 },
      );
      control.click();
      await vi.waitFor(
        () =>
          expect(
            useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? [],
          ).toHaveLength(1),
        WAIT,
      );
      expect(readComposerDraftPrompt(altRef)).toBe("");
      expect(readComposerDraftPrompt(app.ref)).toContain("Pop out message");
      const content = popDoc.querySelector<HTMLElement>(".ch-content")!;
      content.focus();
      expect(popDoc.activeElement).toBe(content);
      content.dispatchEvent(
        new (pop as typeof window).KeyboardEvent("keydown", {
          key: "/",
          bubbles: true,
          cancelable: true,
        }),
      );
      expect(popDoc.activeElement?.getAttribute("aria-label")).toBe("Find a skill");
    } finally {
      closeThreadPopout(app.ref);
    }
  },
);

it(
  "refuses queued edits, pending questions and cross-tab draft conflicts without modifying drafts",
  { timeout: 60_000 },
  async () => {
    {
      const thread = threadWithHistory("panel-queued", 1);
      const original = thread.items[0]!;
      if (original.type !== "user_message") throw new Error("Expected user message");
      const queuedFixture = {
        ...thread,
        items: [{ ...original, inputIntent: "queued_turn" as const }],
        runs: [{ ...thread.runs[0]!, status: "queued" as const, startedAt: null, completedAt: null }],
      };
      const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
      __setClientSettingsForTests({
        ...DEFAULT_CLIENT_SETTINGS,
        onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
      });
      await page.viewport(1440, 900);
      using _env = installFakeEnvironment([queuedFixture]);
      const router = getRouter(
        createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
      );
      await router.load();
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
      await using _app = await render(<AppRoot router={router} />, { router: false });
      await userEvent.click(page.getByRole("button", { name: "Edit queued message", exact: true }));
      await see(composer).toHaveTextContent("Queued message");
      await userEvent.click(composer);
      await userEvent.keyboard(" -- keep this edit");
      const q = queuedRunEditDraftId(ref, thread.runs[0]!.id);
      const previousQueued = readComposerDraftPrompt(q);
      const previousParent = readComposerDraftPrompt(ref);
      await userEvent.click(sidebarSkillsButton());
      await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
      await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
      await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
      await see(page.getByRole("alert")).toHaveTextContent(
        "Message unavailable or changed. Copy the text instead.",
      );
      expect(readComposerDraftPrompt(q)).toBe(previousQueued);
      expect(readComposerDraftPrompt(ref)).toBe(previousParent);
    }
    const base = threadWithHistory("panel-guard", 1);
    const time = base.runs[0]!.requestedAt;
    const reqId = RuntimeRequestId.make("awaiting");
    const nodeId = NodeId.make("node-awaiting");
    const guarded = {
      ...base,
      runtimeRequests: [
        {
          id: reqId,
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
        ...base.items,
        {
          id: TurnItemId.make("q"),
          threadId: base.id,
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
          requestId: reqId,
          questions: [
            {
              id: "basis",
              header: "Basis",
              question: "Which revision?",
              options: [{ label: "A", description: "Rev A" }],
              multiSelect: false,
            },
          ],
        },
      ],
    };
    {
      const ref = scopeThreadRef(ENVIRONMENT_ID, guarded.id);
      __setClientSettingsForTests({
        ...DEFAULT_CLIENT_SETTINGS,
        onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
      });
      await page.viewport(1440, 900);
      using _env = installFakeEnvironment([guarded]);
      const router = getRouter(
        createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${guarded.id}`] }),
      );
      await router.load();
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
      await using _app = await render(<AppRoot router={router} />, { router: false });
      await see(page.getByText("Which revision?").last()).toBeVisible();
      await userEvent.click(sidebarSkillsButton());
      await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
      await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
      await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
      await see(page.getByRole("alert")).toHaveTextContent(
        "Message unavailable or changed. Copy the text instead.",
      );
      expect(useComposerDraftStore.getState().getComposerDraft(ref)?.reviewComments ?? []).toHaveLength(0);
    }

    // Cross-tab conflict refusal on an ordinary thread.
    {
      const app = await openThread("panel-conflict");
      using _env = app.environment;
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
      await using _app = await render(<AppRoot router={app.router} />, { router: false });
      await see(composer).toBeVisible();
      await userEvent.click(sidebarSkillsButton());
      await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
      await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
      const previous = localStorage.getItem(COMPOSER_DRAFT_STORAGE_KEY);
      const saved =
        previous === null
          ? {
              version: useComposerDraftStore.persist.getOptions().version,
              state: { draftsByThreadKey: {}, draftThreadsByThreadKey: {} },
            }
          : JSON.parse(previous);
      saved.state.draftsByThreadKey[composerTargetKey(app.ref)] = {
        prompt: "Other tab edit",
        attachments: [],
      };
      try {
        localStorage.setItem(COMPOSER_DRAFT_STORAGE_KEY, JSON.stringify(saved));
        await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
        await see(page.getByRole("alert")).toHaveTextContent(
          "Message unavailable or changed. Copy the text instead.",
        );
        expect(localStorage.getItem(COMPOSER_DRAFT_STORAGE_KEY)).toContain("Other tab edit");
        expect(
          useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? [],
        ).toHaveLength(0);
      } finally {
        if (previous === null) localStorage.removeItem(COMPOSER_DRAFT_STORAGE_KEY);
        else localStorage.setItem(COMPOSER_DRAFT_STORAGE_KEY, previous);
      }
    }
  },
);
