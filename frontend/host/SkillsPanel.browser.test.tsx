import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  NodeId,
  RuntimeRequestId,
  TurnItemId,
  WS_METHODS,
  type ProjectReadFileInput,
} from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { projectComposerContextForProvider } from "@t3tools/shared/composerContextReferences";
import { createMemoryHistory } from "@tanstack/react-router";
import * as Effect from "effect/Effect";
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
  readComposerDraftPrompt,
  useComposerDraftStore,
} from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import catalog from "./catalog.json";
import {
  CODEX_PROVIDER,
  ENVIRONMENT_ID,
  PROJECT_ID,
  answerRpc,
  dispatchedCommands,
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

async function openThread(
  id: string,
  options?: { providers?: ReadonlyArray<unknown>; acceptCommands?: boolean },
) {
  localStorage.removeItem("t3code:preview-panel-width");
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1440, 900);
  const thread = threadWithHistory(id, 1);
  const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
  const environment = installFakeEnvironment([thread], {
    ...(options?.providers ? { providers: options.providers } : {}),
    ...(options?.acceptCommands ? { acceptCommands: options.acceptCommands } : {}),
  });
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
}

const instrumentSkill = catalog.methods.find((m) => m.name === "develop-an-instrument")!;

it(
  "adds a library skill as a removable quote beside a started message and attachment",
  { timeout: 60_000 },
  async () => {
    const app = await openThread("panel-quote");
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    const store = useComposerDraftStore.getState();
    store.setRuntimeMode(app.ref, "approval-required");
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();

    useRightPanelStore.getState().open(app.ref, "files");
    attachNotes(app.ref);
    await userEvent.click(composer);
    await userEvent.keyboard("{Control>}{End}{/Control}Keep these notes. ");
    const before = [...dispatchedCommands()];

    await userEvent.click(sidebarSkillsButton());
    const search = page.getByLabelText("Find a skill", { exact: true });
    await see(search).toBeVisible();
    await see(page.getByRole("button", { name: "Files", exact: true })).toBeVisible();
    expect(app.router.state.location.pathname).toBe(app.path);

    // Every visible button inside the Skills panel carries a readable label (no unnamed icons).
    const buttons = [...document.querySelectorAll(".ch-panel button")].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el.offsetParent !== null,
    );
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      const style = getComputedStyle(button);
      expect(Number.parseFloat(style.fontSize)).toBeGreaterThan(0);
      expect((button.textContent ?? "").trim().length).toBeGreaterThan(0);
    }

    await search.fill("Excel");
    const resultRow = page.getByRole("button", { name: /^Develop an instrument/ }).first();
    await see(resultRow).toBeVisible();
    expect(resultRow.element().textContent).toContain("spreadsheet");

    await userEvent.click(resultRow);
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).toBeVisible();
    await see(page.getByLabelText("Read a resource")).toBeVisible();
    const addButton = page.getByRole("button", { name: "Add to message", exact: true });
    await see(addButton).toBeVisible();
    // Only Add to message is filled in the right panel; the other three actions are outlined.
    expect(addButton.element().classList.contains("ch-primary")).toBe(true);
    for (const outlined of ["Copy skill", "Save package", "Save file"]) {
      expect(
        page.getByRole("button", { name: outlined, exact: true }).element().classList.contains("ch-primary"),
      ).toBe(false);
    }
    // Maximising the panel shows the destination conversation before adding.
    useRightPanelStore.getState().setMaximized(app.ref, true);
    const dest = page.getByTestId("skills-panel-destination");
    await see(dest).toBeVisible();
    expect(dest.element().textContent).toContain("Thread panel-quote");
    useRightPanelStore.getState().setMaximized(app.ref, false);
    await expect.element(dest).not.toBeInTheDocument();

    await userEvent.click(addButton);
    await see(page.getByRole("button", { name: "Added to message", exact: true })).toBeVisible();

    const draft = () => useComposerDraftStore.getState().getComposerDraft(app.ref);
    await vi.waitFor(() => expect(draft()?.reviewComments).toHaveLength(1), WAIT);
    expect(draft()!.reviewComments[0]!.diff).toBe(instrumentSkill.files["SKILL.md"]);
    expect(draft()!.reviewComments[0]!.text).toBe(
      "Skill chosen by the user from Chirality Library 5.4.0 (unedited).\nCompanion files: https://github.com/sgttomas/chirality-library/tree/f07ba047d05c061531b3fb4cf20a43d592a39fdc/skills/develop-an-instrument",
    );
    expect(draft()!.reviewComments[0]!.filePath).toBe("develop-an-instrument.md");
    expect(draft()!.files.map((item) => item.name)).toEqual(["notes.txt"]);
    expect(draft()!.runtimeMode).toBe("approval-required");
    expect(readComposerDraftPrompt(app.ref)).toContain("Keep these notes.");

    // Remove the added quote chip from the composer and verify everything else stayed intact.
    await userEvent.click(composer);
    await userEvent.keyboard("{Control>}{End}{/Control}{Backspace}");
    if ((draft()?.reviewComments.length ?? 0) > 0) {
      await userEvent.keyboard("{Backspace}");
    }
    await vi.waitFor(() => expect(draft()?.reviewComments ?? []).toHaveLength(0), WAIT);
    expect(readComposerDraftPrompt(app.ref)).toContain("Keep these notes.");
    expect(draft()!.files.map((item) => item.name)).toEqual(["notes.txt"]);
    expect(draft()!.runtimeMode).toBe("approval-required");
    expect(
      dispatchedCommands()
        .slice(before.length)
        .filter((cmd) => cmd.type !== "thread.visit"),
    ).toEqual([]);
  },
);

it(
  "inserts a removable $skill tag when the provider has the exact byte-for-byte skill",
  { timeout: 60_000 },
  async () => {
    const skillDir = "/isolated-home/.claude/skills/develop-an-instrument";
    const provider = {
      ...CODEX_PROVIDER,
      skills: [
        {
          name: "develop-an-instrument",
          path: `${skillDir}/SKILL.md`,
          enabled: true,
          scope: "user",
          description: instrumentSkill.description,
        },
      ],
    };
    const app = await openThread("panel-tag", { providers: [provider] });
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    const readPaths: string[] = [];
    using _read = answerRpc(WS_METHODS.projectsReadFile, (input: ProjectReadFileInput) => {
      readPaths.push(input.relativePath);
      const rel = input.relativePath.replace(`${skillDir}/`, "");
      const contents = (instrumentSkill.files as Record<string, string>)[rel];
      return contents === undefined
        ? Effect.succeed({
            relativePath: input.relativePath,
            contents: "",
            truncated: false,
            exists: false,
          })
        : Effect.succeed({
            relativePath: input.relativePath,
            contents,
            truncated: false,
            exists: true,
          });
    });

    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    attachNotes(app.ref, "calc.txt");
    await userEvent.click(composer);
    await userEvent.keyboard("{Control>}{End}{/Control}Review this calc. ");
    const before = [...dispatchedCommands()];

    await userEvent.click(sidebarSkillsButton());
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    await see(page.getByRole("button", { name: "Added to message", exact: true })).toBeVisible();

    const draft = () => useComposerDraftStore.getState().getComposerDraft(app.ref);
    expect(draft()?.reviewComments ?? []).toHaveLength(0);
    expect(readPaths.sort()).toEqual(
      Object.keys(instrumentSkill.files)
        .map((rel) => `${skillDir}/${rel}`)
        .sort(),
    );
    expect(readComposerDraftPrompt(app.ref)).toContain("Review this calc.");
    expect(readComposerDraftPrompt(app.ref)).toContain("$develop-an-instrument");
    expect(draft()!.files.map((item) => item.name)).toEqual(["calc.txt"]);

    // Delete the inserted $skill chip at the end of the composer.
    await userEvent.click(composer);
    await userEvent.keyboard("{Control>}{End}{/Control}{Backspace}{Backspace}");
    await vi.waitFor(
      () => expect(readComposerDraftPrompt(app.ref)).not.toContain("$develop-an-instrument"),
      WAIT,
    );
    expect(readComposerDraftPrompt(app.ref)).toContain("Review this calc.");
    expect(draft()!.files.map((item) => item.name)).toEqual(["calc.txt"]);
    expect(
      dispatchedCommands()
        .slice(before.length)
        .filter((cmd) => cmd.type !== "thread.visit"),
    ).toEqual([]);
  },
);

it(
  "falls back to a quote when the provider skill differs or the user edits a copy",
  { timeout: 60_000 },
  async () => {
    const skillDir = "/opt/skills/develop-an-instrument";
    const provider = {
      ...CODEX_PROVIDER,
      skills: [
        {
          name: "develop-an-instrument",
          path: `${skillDir}/SKILL.md`,
          enabled: true,
          scope: "user",
          description: instrumentSkill.description,
        },
      ],
    };
    const app = await openThread("panel-mismatch", { providers: [provider] });
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    let alterEntry = true;
    using _read = answerRpc(WS_METHODS.projectsReadFile, (input: ProjectReadFileInput) => {
      const rel = input.relativePath.replace(`${skillDir}/`, "");
      const contents = (instrumentSkill.files as Record<string, string>)[rel];
      if (contents === undefined) {
        return Effect.succeed({
          relativePath: input.relativePath,
          contents: "",
          truncated: false,
          exists: false,
        });
      }
      return Effect.succeed({
        relativePath: input.relativePath,
        contents: rel === "SKILL.md" && alterEntry ? contents + "\n" : contents,
        truncated: false,
        exists: true,
      });
    });

    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(sidebarSkillsButton());
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    await see(page.getByRole("button", { name: "Added to message", exact: true })).toBeVisible();

    const draft = () => useComposerDraftStore.getState().getComposerDraft(app.ref);
    expect(draft()!.reviewComments).toHaveLength(1);
    expect(readComposerDraftPrompt(app.ref)).not.toContain("$develop-an-instrument");

    // Edit a copy while the provider copy matches byte for byte: edited copy still uses quote.
    alterEntry = false;
    await userEvent.click(page.getByRole("button", { name: "Edit a copy", exact: true }));
    const editor = page.getByLabelText("Editable skill copy", { exact: true });
    await see(editor).toBeVisible();
    await editor.fill("My custom local variation.");
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    await vi.waitFor(() => expect(draft()!.reviewComments).toHaveLength(2), WAIT);
    expect(draft()!.reviewComments[1]!.diff).toContain("My custom local variation.");
    expect(draft()!.reviewComments[1]!.text).toBe(
      "Skill chosen by the user (edited copy based on Chirality Library 5.4.0).\nCompanion files: https://github.com/sgttomas/chirality-library/tree/f07ba047d05c061531b3fb4cf20a43d592a39fdc/skills/develop-an-instrument",
    );
    expect(readComposerDraftPrompt(app.ref)).not.toContain("$develop-an-instrument");
  },
);

it(
  "falls back to a quote when the provider lists two copies of the same name in either order",
  { timeout: 90_000 },
  async () => {
    const projectDir = "/work/project/.claude/skills/develop-an-instrument";
    const userDir = "/isolated-home/.claude/skills/develop-an-instrument";
    const entry = (dir: string, scope: "project" | "user") => ({
      name: "develop-an-instrument",
      path: `${dir}/SKILL.md`,
      enabled: true,
      scope,
      description: instrumentSkill.description,
    });
    const cases: ReadonlyArray<{
      readonly id: string;
      readonly skills: ReadonlyArray<ReturnType<typeof entry>>;
      readonly matchingDir: string;
    }> = [
      { id: "dup-project-first", skills: [entry(projectDir, "project"), entry(userDir, "user")], matchingDir: projectDir },
      { id: "dup-user-first", skills: [entry(userDir, "user"), entry(projectDir, "project")], matchingDir: projectDir },
      { id: "dup-user-match", skills: [entry(userDir, "user"), entry(projectDir, "project")], matchingDir: userDir },
    ];
    for (const scenario of cases) {
      const app = await openThread(scenario.id, {
        providers: [{ ...CODEX_PROVIDER, skills: scenario.skills }],
      });
      using _env = app.environment;
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
      const readPaths: string[] = [];
      using _read = answerRpc(WS_METHODS.projectsReadFile, (input: ProjectReadFileInput) => {
        readPaths.push(input.relativePath);
        const prefix = input.relativePath.startsWith(`${projectDir}/`) ? projectDir : userDir;
        const rel = input.relativePath.slice(prefix.length + 1);
        const contents = (instrumentSkill.files as Record<string, string>)[rel];
        if (contents === undefined) {
          return Effect.succeed({ relativePath: input.relativePath, contents: "", truncated: false, exists: false });
        }
        return Effect.succeed({
          relativePath: input.relativePath,
          contents: rel === "SKILL.md" && prefix !== scenario.matchingDir ? contents + "\n# local\n" : contents,
          truncated: false,
          exists: true,
        });
      });
      await using _app = await render(<AppRoot router={app.router} />, { router: false });
      await see(composer).toBeVisible();
      await userEvent.click(sidebarSkillsButton());
      await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
      await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
      await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
      await see(page.getByRole("button", { name: "Added to message", exact: true })).toBeVisible();
      expect(readPaths).toEqual([]);
      const draft = useComposerDraftStore.getState().getComposerDraft(app.ref);
      expect(draft?.reviewComments).toHaveLength(1);
      expect(readComposerDraftPrompt(app.ref)).not.toContain("$develop-an-instrument");
    }
  },
);

it(
  "opens Skills at search from /skills without disturbing a started message",
  { timeout: 60_000 },
  async () => {
    const app = await openThread("panel-slash-skills");
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(sidebarSkillsButton());
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).toBeVisible();

    await userEvent.click(composer);
    await userEvent.keyboard("Review pump sizing ");
    const before = [...dispatchedCommands()];
    await userEvent.keyboard("/skills");
    const option = page.getByRole("option", { name: /\/skills/ });
    await see(option).toBeVisible();
    await userEvent.click(option);

    await see(page.getByLabelText("Find a skill", { exact: true })).toBeVisible();
    expect(page.getByRole("heading", { name: "Develop an instrument", exact: true }).query()).toBeNull();
    expect(readComposerDraftPrompt(app.ref)).toBe("Review pump sizing ");
    expect(
      dispatchedCommands()
        .slice(before.length)
        .filter((cmd) => cmd.type !== "thread.visit"),
    ).toEqual([]);

    // Re-entering Skills after switching tabs preserves the open skill instead of re-triggering /skills.
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).toBeVisible();
    useRightPanelStore.getState().open(app.ref, "files");
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).not.toBeInTheDocument();
    useRightPanelStore.getState().open(app.ref, "skills");
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).toBeVisible();
  },
);

it(
  "sends the quoted skill with its provenance note and pinned Library folder",
  { timeout: 60_000 },
  async () => {
    const app = await openThread("panel-send", { acceptCommands: true });
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(composer);
    await userEvent.keyboard("Compare sizing ");
    await userEvent.click(sidebarSkillsButton());
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    await see(page.getByRole("button", { name: "Added to message", exact: true })).toBeVisible();

    await userEvent.click(composer);
    await userEvent.keyboard("{Enter}");
    const sent = () =>
      dispatchedCommands().find(
        (command) =>
          command.type === "message.dispatch" && JSON.stringify(command).includes("Compare sizing"),
      ) as
        | {
            readonly text: string;
            readonly context?: {
              readonly records: ReadonlyArray<Record<string, unknown>>;
            };
          }
        | undefined;
    await vi.waitFor(() => expect(sent()).toBeDefined(), WAIT);
    const record = sent()!.context?.records[0];
    expect(record).toMatchObject({
      kind: "review-comment",
      filePath: "develop-an-instrument.md",
      text: "Skill chosen by the user from Chirality Library 5.4.0 (unedited).\nCompanion files: https://github.com/sgttomas/chirality-library/tree/f07ba047d05c061531b3fb4cf20a43d592a39fdc/skills/develop-an-instrument",
      diff: instrumentSkill.files["SKILL.md"],
    });
    const projected = projectComposerContextForProvider({
      text: sent()!.text,
      records: sent()!.context!.records as Parameters<
        typeof projectComposerContextForProvider
      >[0]["records"],
    });
    expect(projected).toContain(
      "Companion files: https://github.com/sgttomas/chirality-library/tree/f07ba047d05c061531b3fb4cf20a43d592a39fdc/skills/develop-an-instrument",
    );
    expect(projected).toContain("# Develop an instrument");
  },
);

it(
  "refuses an oversize skill without truncating and leaves Copy available",
  { timeout: 60_000 },
  async () => {
    const app = await openThread("panel-oversize");
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(sidebarSkillsButton());
    const oversize = "# Too big\n" + "a".repeat(33_000);
    await userEvent.upload(
      page.getByLabelText("Open a skill file", { exact: true }),
      new File([oversize], "oversize.md", { type: "text/markdown" }),
    );
    await see(page.getByRole("button", { name: "Add to message", exact: true })).toBeVisible();
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    await see(page.getByRole("alert")).toHaveTextContent(
      `Too long to add to the message (${oversize.length} characters; limit 32000). Copy it instead.`,
    );
    expect(page.getByRole("button", { name: "Added to message", exact: true }).query()).toBeNull();
    expect(page.getByRole("button", { name: "Copy skill", exact: true }).element()).toBeEnabled();
    expect(useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? []).toHaveLength(0);
  },
);

it(
  "refuses pending questions and cross-tab draft conflicts without modifying drafts",
  { timeout: 60_000 },
  async () => {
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

it("opens the full SkillPage when no conversation is open", { timeout: 30_000 }, async () => {
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1440, 900);
  using _env = installFakeEnvironment([], { providers: [], settings: { workflowsEnabled: false } });
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/workflows?env=${ENVIRONMENT_ID}`] }),
  );
  await router.load();
  using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
  await using _app = await render(<AppRoot router={router} />, { router: false });
  await see(page.getByText("Workflows are off", { exact: true })).toBeVisible();
  await userEvent.click(page.getByRole("button", { name: "Toggle main sidebar" }).first());
  const skillsLink = page
    .getByRole("navigation", { name: "Skills and workflows" })
    .getByRole("link", { name: "Skills", exact: true });
  await userEvent.click(skillsLink);
  await see(page.getByRole("heading", { name: "What would you like to do?" })).toBeVisible();
  expect(router.state.location.pathname).toBe("/workflows");
  expect(router.state.location.search.skills).toBe(true);
});
