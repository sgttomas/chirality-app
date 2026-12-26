import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  EnvironmentId,
  WS_METHODS,
  type WorkflowRun,
  type WorkflowStep,
  type WorkflowQuestion,
} from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { createMemoryHistory } from "@tanstack/react-router";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/components/workflows/WorkflowsPage";
import { startMainAppLocationTracking } from "~/components/sidebar/mainAppLocation";
import { DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import "~/index.css";
import { getRouter } from "~/router";
import { buildFileReviewComment } from "~/reviewCommentContext";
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

// Only the transport is substituted. Use the host router, composer, panel and workflow views.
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
const add = button("Add to message");
const copy = button("Copy");
const insert = button("Insert in draft");
const review = page.getByRole("region", { name: "Draft from Workflows" });
const fileName = "inspection.ts";
const source = "const first = 1;\nconst second = 2;\n";
const startedAt = "2026-01-01T00:00:00.000Z";
const endedAt = "2026-01-01T00:01:00.000Z";
const options = { timeout: 45_000 };

const oversize = "//" + "x".repeat(32001);
function observeServer() {
  const run: WorkflowRun = {
    runId: "run-74",
    workflow: "inspect",
    version: 7,
    title: "Inspect pump",
    status: "completed",
    detail: null,
    result: { rating: "clear" },
    pauses: 0,
    retired: false,
    resumesAt: null,
    parentRunId: null,
    parentStep: null,
    startedAt,
    updatedAt: endedAt,
    endedAt,
  };
  const pending: WorkflowRun = {
    ...run,
    runId: "run-75",
    title: "Verify gauge",
    status: "waiting",
    endedAt: null,
    result: null,
  };
  const questions: WorkflowQuestion[] = [
    {
      runId: pending.runId,
      name: "accept",
      askedAt: endedAt,
      thread: null,
      request: {
        title: "Keep reading?",
        choices: ["Keep", "Drop"],
        data: { body: "Review gauge", private: "unshown" },
      },
    },
  ];
  const steps: WorkflowStep[] = [
    {
      name: "Read gauge",
      kind: "step",
      status: "completed",
      attempts: 1,
      detail: null,
      threadId: null,
      environmentId: null,
      result: { pressure: "42 kPa" },
      said: null,
      startedAt,
      endedAt,
    },
  ];
  const calls: string[] = [];
  const handlers = [
    answerRpc(WS_METHODS.workflowsSubscribe, () =>
      Stream.make({ workflows: [], runs: [run, pending], questions }),
    ),
    answerRpc(WS_METHODS.workflowsGet, ({ runId }: { runId: string }) =>
      Effect.succeed({
        run: runId === pending.runId ? pending : run,
        steps,
        questions: runId === pending.runId ? questions : [],
        references: [],
      }),
    ),
    answerRpc(WS_METHODS.workflowsGetDefinition, () =>
      Effect.succeed({
        directory: "/example",
        single: false,
        files: [
          { name: fileName, source, workflows: ["inspect@7"], problems: [] },
          { name: "large.ts", source: oversize, workflows: [], problems: [] },
        ],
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

async function visit(id: string, form: "thread" | "draft" | "none" = "thread") {
  const resources = new AsyncDisposableStack();
  try {
    const thread = threadWithHistory(id, 1);
    resources.use(
      installFakeEnvironment(form === "thread" ? [thread] : [], {
        settings: { workflowsEnabled: true },
      }),
    );
    const server = resources.use(observeServer());
    const store = useComposerDraftStore.getState();
    const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
    const draftId = DraftId.make("quote-" + id);
    if (form === "draft") {
      store.setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId, {
        threadId: thread.id,
        environmentSelection: "manual",
      });
    }
    const target = form === "draft" ? draftId : ref;
    const path =
      form === "draft"
        ? "/draft/" + draftId
        : form === "none"
          ? "/workflows?env=" + ENVIRONMENT_ID
          : "/" + ENVIRONMENT_ID + "/" + thread.id;
    const router = await newRouter(path);
    resources.defer(startMainAppLocationTracking(router));
    resources.use(await render(<AppRoot router={router} />, { router: false }));
    if (form !== "none") await expect.element(composer, wait).toBeVisible();
    const draft = () => store.getComposerDraft(target);
    return {
      router,
      path,
      store,
      target,
      draft,
      draftId,
      server,
      [Symbol.asyncDispose]: () => resources.disposeAsync(),
    };
  } catch (error) {
    await resources.disposeAsync();
    throw error;
  }
}

async function openFile(large = false) {
  await expect.element(button("Definitions").first(), wait).toBeVisible();
  await userEvent.click(button("Definitions").first());
  await userEvent.click(page.getByRole("button", { name: large ? /large\.ts/ : /inspection\.ts/ }));
  await expect.element(copy, wait).toBeVisible();
}

async function accept() {
  await expect.element(review, wait).toBeVisible();
  await expect.element(insert, wait).toBeEnabled();
  await userEvent.click(insert);
  await expect.element(review).not.toBeInTheDocument();
}

for (const form of ["thread", "draft"] as const) {
  it(`adds a removable on-disk definition to the original ${form}`, options, async () => {
    await using app = await visit("definition-" + form, form);
    await userEvent.click(composer);
    await userEvent.keyboard("Keep my notes");
    const file = new File(["notes"], "notes.txt", { type: "text/plain" });
    app.store.addFiles(
      app.target,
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
    const before = app.draft()!.prompt;
    await userEvent.click(workflows);
    await openFile();
    await userEvent.click(add);
    await expect.element(review, wait).toBeVisible();
    expect(app.router.history.location.pathname).toBe(app.path);
    expect(app.draft()!.prompt).toBe(before);
    await accept();
    const comment = app.draft()!.reviewComments[0]!;
    expect(comment.diff).toBe(source);
    expect(comment.filePath).toBe(fileName);
    for (const value of ["Render scenarios", ENVIRONMENT_ID, fileName, "file on disk"]) {
      expect(comment.text).toContain(value);
    }
    expect(comment.text).not.toContain("running");
    expect(app.draft()!.prompt.startsWith(before)).toBe(true);
    await vi.waitFor(() => expect(composer.element().textContent).toContain(fileName));
    await userEvent.click(composer);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{End}{Backspace}");
    if (app.draft()?.reviewComments.length) await userEvent.keyboard("{Backspace}");
    await vi.waitFor(() => expect(app.draft()!.reviewComments).toHaveLength(0));
    expect(app.draft()!.prompt).toContain("Keep my notes");
    expect(app.draft()!.files[0]?.file).toBe(file);
    app.server.check();
  });
}

const editor = () =>
  [...document.querySelectorAll("*")]
    .map((element) =>
      element.shadowRoot?.querySelector<HTMLElement>('[data-content][contenteditable="true"]'),
    )
    .find((content) => content != null);

it(
  "copies edits, keeps them on cancel and brings the confirmed snapshot to the draft",
  options,
  async () => {
    await using app = await visit("dirty");
    using write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await userEvent.click(workflows);
    await openFile();
    await vi.waitFor(() => expect(editor()).toBeTruthy(), wait);
    await userEvent.click(editor()!);
    await userEvent.keyboard("{Control>}{Home}{/Control}");
    await userEvent.keyboard("changed");
    await expect.element(page.getByText("Unsaved changes")).toBeVisible();
    await userEvent.click(copy);
    expect(write.mock.calls[0]?.[0]).toContain("changed");
    expect(write.mock.calls[0]?.[0]).toContain("unsaved edits");
    const dialog = page.getByRole("alertdialog", { name: "Leave without saving?" });
    await userEvent.click(add);
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await expect.element(dialog).not.toBeInTheDocument();
    expect(app.router.state.location.search.file).toBe(fileName);
    expect(editor()?.textContent).toContain("changed");
    expect(app.draft()?.reviewComments ?? []).toHaveLength(0);
    await userEvent.click(add);
    await userEvent.click(dialog.getByRole("button", { name: "Confirm" }));
    await accept();
    const comment = app.draft()!.reviewComments[0]!;
    expect(comment.diff).toContain("changed");
    expect(comment.text + "\n\n" + comment.diff).toBe(write.mock.calls[0]?.[0]);
    app.server.check();
  },
);

for (const part of ["summary", "step", "question", "result"] as const) {
  it(`quotes a run ${part} from the server without operating it`, options, async () => {
    await using app = await visit("run-" + part);
    await userEvent.click(workflows);
    await userEvent.click(
      page.getByRole("option", { name: part === "question" ? /Verify gauge/ : /Inspect pump/ }),
    );
    if (part === "question")
      await expect.element(page.getByRole("heading", { name: "Keep reading?" })).toBeVisible();
    if (part === "step")
      await userEvent.click(page.getByText("Read gauge", { exact: true }).first());
    const action =
      part === "step" || part === "result"
        ? page
            .getByRole("region", { name: "What happened" })
            .getByRole("button", { name: "Add to message" })
        : add.first();
    await expect.element(action, wait).toBeVisible();
    using write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const copyAction =
      part === "step" || part === "result"
        ? page.getByRole("region", { name: "What happened" }).getByRole("button", { name: "Copy" })
        : copy.first();
    await userEvent.click(copyAction);
    await userEvent.click(action);
    await accept();
    const comment = app.draft()!.reviewComments[0]!;
    for (const value of [
      "Render scenarios",
      ENVIRONMENT_ID,
      "inspect version 7",
      part === "question" ? "observed from run run-75" : "observed from run run-74",
      part === "question" ? "waiting" : "completed",
    ]) {
      expect(comment.text).toContain(value);
    }
    const detail = {
      summary: "Inspect pump",
      step: "Step Read gauge (completed)\npressure: 42 kPa",
      question: "Waiting question: accept\nKeep reading?\nReview gauge\nKeep\nDrop",
      result: "Result\nrating: clear",
    };
    expect(comment.diff).toContain(detail[part]);
    expect(comment.diff).not.toContain("unshown");
    expect(write.mock.calls[0]?.[0]).toBe(comment.text + "\n\n" + comment.diff);
    app.server.check();
  });
}

for (const reason of ["no origin", "moved draft", "oversize", "open code block"] as const) {
  it(`keeps Copy and leaves drafts intact with ${reason}`, options, async () => {
    const contents = reason === "oversize" ? oversize : source;
    await using app = await visit(
      "boundary-" + reason.replaceAll(" ", "-"),
      reason === "no origin" ? "none" : "draft",
    );
    using write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    if (reason !== "no origin") {
      app.store.setPrompt(app.target, reason === "open code block" ? "Notes\n```ts\n" : "Notes");
      await vi.waitFor(() => expect(composer.element().textContent).toContain("Notes"));
      await userEvent.click(workflows);
    }
    const before = app.draft()?.prompt;
    await openFile(reason === "oversize");
    if (reason === "moved draft") {
      await expect.element(add).toBeVisible();
      app.store.setDraftThreadContext(app.draftId, {
        projectRef: scopeProjectRef(EnvironmentId.make("different-machine"), PROJECT_ID),
      });
      expect(app.store.getDraftSession(app.draftId)?.environmentId).toBe("different-machine");
    }
    if (reason === "moved draft" || reason === "no origin") {
      await expect.element(add).not.toBeInTheDocument();
    } else {
      await userEvent.click(add);
      await expect
        .element(page.getByText(reason === "oversize" ? /limit 32,000/ : /inside a code block/))
        .toBeVisible();
    }
    await userEvent.click(copy);
    expect(write.mock.calls[0]?.[0]).toContain(contents);
    expect(app.router.state.location.search.file).toBe(
      reason === "oversize" ? "large.ts" : fileName,
    );
    expect(app.draft()?.prompt).toBe(before);
    expect(app.draft()?.reviewComments ?? []).toHaveLength(0);
    app.server.check();
  });
}

it("quotes just the selected characters with the editor's line number", options, async () => {
  await using app = await visit("selection");
  await userEvent.click(workflows);
  await openFile();
  await vi.waitFor(() => expect(editor()).toBeTruthy(), wait);
  const line = editor()!.querySelector<HTMLElement>('[data-line="2"]')!;
  await userEvent.click(line, { position: { x: 1, y: 5 } });
  await userEvent.keyboard(
    "{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}",
  );
  await userEvent.click(add);
  await accept();
  expect(app.draft()!.reviewComments).toMatchObject([{ diff: "const", rangeLabel: "L2" }]);
  app.server.check();
});

it("keeps unsaved work if the draft moves during the leave prompt", options, async () => {
  await using app = await visit("move-in-flight", "draft");
  await userEvent.click(workflows);
  await openFile();
  await vi.waitFor(() => expect(editor()).toBeTruthy(), wait);
  await userEvent.click(editor()!);
  await userEvent.keyboard("{Control>}{Home}{/Control}");
  await userEvent.keyboard("unsaved");
  await expect.element(page.getByText("Unsaved changes")).toBeVisible();
  await userEvent.click(add);
  const dialog = page.getByRole("alertdialog", { name: "Leave without saving?" });
  await expect.element(dialog).toBeVisible();
  app.store.setDraftThreadContext(app.draftId, {
    projectRef: scopeProjectRef(EnvironmentId.make("another-server"), PROJECT_ID),
  });
  await userEvent.click(dialog.getByRole("button", { name: "Confirm" }));
  await expect.element(page.getByText(/Draft unavailable or changed/)).toBeVisible();
  expect(app.router.state.location.search.file).toBe(fileName);
  expect(editor()?.textContent).toContain("unsaved");
  await expect.element(copy).toBeVisible();
  expect(app.draft()?.reviewComments ?? []).toHaveLength(0);
  app.server.check();
});

for (const limit of ["record", "message"] as const) {
  it(`rechecks the ${limit} limit after returning from Workflows`, options, async () => {
    await using app = await visit("limit-" + limit);
    await userEvent.click(workflows);
    await openFile();
    await userEvent.click(add);
    await expect.element(review, wait).toBeVisible();
    await expect.element(insert).toBeEnabled();
    if (limit === "record") {
      app.store.setReviewComments(
        app.target,
        Array.from({ length: 200 }, (_, i) =>
          buildFileReviewComment({
            id: crypto.randomUUID(),
            filePath: "notes.txt",
            startLine: 1,
            endLine: 1,
            text: "",
            contents: "Reading " + i,
          }),
        ),
      );
    } else {
      app.store.setPrompt(app.target, "a".repeat(119_980));
    }
    const before = app.draft()!;
    await userEvent.click(insert);
    await expect.element(review.getByRole("alert")).toBeVisible();
    expect(review.element().textContent).toContain("message limit");
    await expect.element(review.getByRole("button", { name: "Copy" })).toBeVisible();
    expect(app.draft()?.prompt).toBe(before.prompt);
    expect(app.draft()?.reviewComments).toEqual(before.reviewComments);
    app.server.check();
  });
}
