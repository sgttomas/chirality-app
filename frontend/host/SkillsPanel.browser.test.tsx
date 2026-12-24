import { scopeThreadRef } from "@t3tools/client-runtime/environment";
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
import { readComposerDraftPrompt, useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import catalog from "./catalog.json";
import {
  ENVIRONMENT_ID,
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
