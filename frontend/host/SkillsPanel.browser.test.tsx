import { formatInlineContextReference } from "@t3tools/client-runtime/composer-editor/inline-context-references";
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
import { reviewCommentContextReference } from "~/lib/composerContextRecords";
import { useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import { buildSkillReviewComment } from "./transfer";
import catalog from "./catalog.json";
import {
  CODEX_PROVIDER,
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

async function openThreads(
  ids: ReadonlyArray<string>,
  options?: { providers?: ReadonlyArray<unknown>; acceptCommands?: boolean },
) {
  localStorage.removeItem("t3code:preview-panel-width");
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1440, 900);
  const threads = ids.map((id) => threadWithHistory(id, 1));
  const refs = threads.map((thread) => scopeThreadRef(ENVIRONMENT_ID, thread.id));
  const environment = installFakeEnvironment(threads, {
    ...(options?.providers ? { providers: options.providers } : {}),
    ...(options?.acceptCommands ? { acceptCommands: options.acceptCommands } : {}),
  });
  const path = `/${ENVIRONMENT_ID}/${threads[0]!.id}`;
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  return { environment, threads, refs, path, router };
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
const expectedProvenance =
  "Skill chosen by the user from Chirality Library 5.4.0 (unedited).\nCompanion files: beside an installed develop-an-instrument skill of Chirality Library 5.4.0, or https://github.com/sgttomas/chirality-library/tree/f07ba047d05c061531b3fb4cf20a43d592a39fdc/skills/develop-an-instrument";

it(
  "adds, reflects, removes and sends a quoted skill beside a started message and attachment",
  { timeout: 90_000 },
  async () => {
    const app = await openThreads(["panel-quote", "panel-other"], { acceptCommands: true });
    const [ref, otherRef] = [app.refs[0]!, app.refs[1]!];
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    const store = useComposerDraftStore.getState();
    store.setRuntimeMode(ref, "approval-required");
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();

    useRightPanelStore.getState().open(ref, "files");
    attachNotes(ref);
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
      expect(Number.parseFloat(getComputedStyle(button).fontSize)).toBeGreaterThan(0);
      expect((button.textContent ?? "").trim().length).toBeGreaterThan(0);
    }

    // Plain-words search falls back to Closest matches.
    await search.fill("not comparing the same thing");
    await see(page.getByRole("heading", { name: "Closest matches", exact: true })).toBeVisible();
    await see(page.getByRole("button", { name: /^Question the comparison/ }).first()).toBeVisible();

    await search.fill("Excel");
    const resultRow = page.getByRole("button", { name: /^Develop an instrument/ }).first();
    await see(resultRow).toBeVisible();
    expect(resultRow.element().textContent).toContain("spreadsheet");

    await userEvent.click(resultRow);
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).toBeVisible();
    const resourceSelect = page.getByLabelText("Read a resource");
    await see(resourceSelect).toBeVisible();
    const addButton = page.getByRole("button", { name: "Add to message", exact: true });
    const removeButton = page.getByRole("button", { name: "Remove from message", exact: true });
    await see(addButton).toBeVisible();
    // Only Add to message is filled in the right panel; the other three actions are outlined.
    expect(addButton.element().classList.contains("ch-primary")).toBe(true);
    for (const outlined of ["Copy skill", "Save package", "Save file"]) {
      expect(
        page.getByRole("button", { name: outlined, exact: true }).element().classList.contains("ch-primary"),
      ).toBe(false);
    }
    // Maximising the panel shows the destination conversation before adding.
    useRightPanelStore.getState().setMaximized(ref, true);
    const dest = page.getByTestId("skills-panel-destination");
    await see(dest).toBeVisible();
    expect(dest.element().textContent).toContain("Thread panel-quote");
    useRightPanelStore.getState().setMaximized(ref, false);
    await expect.element(dest).not.toBeInTheDocument();

    // Double-clicking Add to message adds exactly one quote and turns the button to Remove.
    const draft = () => useComposerDraftStore.getState().getComposerDraft(ref);
    await userEvent.dblClick(addButton);
    await see(removeButton).toBeVisible();
    expect(removeButton.element().classList.contains("ch-primary")).toBe(false);
    expect(draft()?.reviewComments).toHaveLength(1);
    expect(draft()!.reviewComments[0]!.diff).toBe(instrumentSkill.files["SKILL.md"]);
    expect(draft()!.reviewComments[0]!.text).toBe(expectedProvenance);
    expect(draft()!.reviewComments[0]!.filePath).toBe("develop-an-instrument.md");
    expect(draft()!.files.map((item) => item.name)).toEqual(["notes.txt"]);
    expect(draft()!.runtimeMode).toBe("approval-required");
    expect(readComposerDraftPrompt(ref)).toContain("Keep these notes.");

    // With execution.json open, the button still reflects and removes SKILL.md, and adds SKILL.md.
    await userEvent.selectOptions(resourceSelect, "execution.json");
    await see(removeButton).toBeVisible();
    await userEvent.click(removeButton);
    await see(addButton).toBeVisible();
    expect(draft()?.reviewComments ?? []).toHaveLength(0);
    expect(readComposerDraftPrompt(ref)).toContain("Keep these notes.");
    expect(draft()!.files.map((item) => item.name)).toEqual(["notes.txt"]);
    expect(draft()!.runtimeMode).toBe("approval-required");
    await userEvent.click(addButton);
    await see(removeButton).toBeVisible();
    expect(draft()?.reviewComments).toHaveLength(1);
    expect(draft()!.reviewComments[0]!.diff).toBe(instrumentSkill.files["SKILL.md"]);
    expect(draft()!.reviewComments[0]!.filePath).toBe("develop-an-instrument.md");
    await userEvent.selectOptions(resourceSelect, "SKILL.md");

    // Deleting the quote chip by hand resets the button to Add to message.
    await userEvent.click(composer);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{End}{Backspace}");
    if ((draft()?.reviewComments.length ?? 0) > 0) {
      await userEvent.keyboard("{Backspace}");
    }
    await vi.waitFor(() => expect(draft()?.reviewComments ?? []).toHaveLength(0), WAIT);
    await see(addButton).toBeVisible();
    expect(readComposerDraftPrompt(ref)).toContain("Keep these notes.");
    expect(draft()!.files.map((item) => item.name)).toEqual(["notes.txt"]);

    // Switching to another thread reflects that thread's empty draft.
    await userEvent.click(addButton);
    await see(removeButton).toBeVisible();
    await app.router.navigate({ to: "/$environmentId/$threadId", params: { environmentId: ENVIRONMENT_ID, threadId: otherRef.threadId } });
    await see(composer).toBeVisible();
    useRightPanelStore.getState().open(otherRef, "skills");
    await see(addButton).toBeVisible();
    await app.router.navigate({ to: "/$environmentId/$threadId", params: { environmentId: ENVIRONMENT_ID, threadId: ref.threadId } });
    await see(removeButton).toBeVisible();
    expect(
      dispatchedCommands()
        .slice(before.length)
        .filter((cmd) => cmd.type !== "thread.visit"),
    ).toEqual([]);

    // Sending delivers exact SKILL.md and provenance note, then resets the button.
    // fakeEnvironment answers /api/attachments/upload with 404; clear the staged file before sending.
    useComposerDraftStore.getState().removeFile(ref, "att-notes.txt");
    await userEvent.click(composer);
    await userEvent.keyboard("{Enter}");
    const sent = () =>
      dispatchedCommands().find(
        (command) =>
          command.type === "message.dispatch" && JSON.stringify(command).includes("Keep these notes."),
      ) as
        | {
            readonly text: string;
            readonly context?: { readonly records: ReadonlyArray<Record<string, unknown>> };
          }
        | undefined;
    await vi.waitFor(() => expect(sent()).toBeDefined(), WAIT);
    await see(addButton).toBeVisible();
    const record = sent()!.context?.records.find((r) => r.kind === "review-comment");
    expect(record).toMatchObject({
      kind: "review-comment",
      filePath: "develop-an-instrument.md",
      text: expectedProvenance,
      diff: instrumentSkill.files["SKILL.md"],
    });
    const projected = projectComposerContextForProvider({
      text: sent()!.text,
      records: sent()!.context!.records as Parameters<
        typeof projectComposerContextForProvider
      >[0]["records"],
    });
    expect(projected).toContain(`  ${expectedProvenance.replaceAll("\n", "\n  ")}`);
    expect(projected).toContain("# Develop an instrument");
  },
);

it(
  "points $ to /skills when no provider skills are installed and opens search via /skills",
  { timeout: 60_000 },
  async () => {
    const app = await openThreads(["panel-slash-skills"], {
      providers: [
        {
          ...CODEX_PROVIDER,
          skills: [],
          workspaceSnapshots: [
            {
              cwd: "/workspace/render",
              checkedAt: "2026-03-17T19:12:28.000Z",
              slashCommands: [],
              skills: [],
            },
          ],
        },
      ],
    });
    const ref = app.refs[0]!;
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();

    await userEvent.click(composer);
    await userEvent.keyboard("$");
    await see(
      page
        .getByRole("paragraph")
        .filter({ hasText: "No skills installed. Try /skills to open the Skills panel." }),
    ).toBeVisible();
    await userEvent.keyboard("{Backspace}");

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
    expect(readComposerDraftPrompt(ref)).toBe("Review pump sizing ");
    expect(
      dispatchedCommands()
        .slice(before.length)
        .filter((cmd) => cmd.type !== "thread.visit"),
    ).toEqual([]);

    // Re-entering Skills after switching tabs preserves the open skill instead of re-triggering /skills.
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).toBeVisible();
    useRightPanelStore.getState().open(ref, "files");
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).not.toBeInTheDocument();
    useRightPanelStore.getState().open(ref, "skills");
    await see(page.getByRole("heading", { name: "Develop an instrument", exact: true })).toBeVisible();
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

it(
  "opens Skills via + menu key, keeps labels visible after file error, and removes only the matching quote copies",
  { timeout: 60_000 },
  async () => {
    const app = await openThreads(["panel-labels-multi"]);
    const ref = app.refs[0]!;
    using _environment = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();

    useRightPanelStore.getState().open(ref, "files");
    await userEvent.click(page.getByRole("button", { name: "Add panel surface", exact: true }));
    await see(page.getByRole("menuitem", { name: /Skills/ })).toBeVisible();
    // The menu reads its keys once it has the focus, a moment after it appears.
    await expect.poll(() => document.activeElement?.closest('[role="menu"]')).not.toBeNull();
    await userEvent.keyboard("k");
    const search = page.getByLabelText("Find a skill", { exact: true });
    await see(search).toBeVisible();

    await search.fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    const addButton = page.getByRole("button", { name: "Add to message", exact: true });
    const removeButton = page.getByRole("button", { name: "Remove from message", exact: true });
    await see(addButton).toBeVisible();

    const panel = document.querySelector<HTMLElement>(".ch-panel")!;
    const unnamed = () =>
      [...panel.querySelectorAll("button")]
        .filter((el) => el.checkVisibility() && el.offsetParent !== null && !el.innerText.trim())
        .map((el) => el.getAttribute("aria-label") ?? el.outerHTML.slice(0, 80));
    expect(unnamed()).toEqual([]);

    await userEvent.upload(
      page.getByLabelText("Open a skill file", { exact: true }),
      new File([""], "empty.md", { type: "text/markdown" }),
    );
    await see(page.getByRole("button", { name: "Dismiss file error", exact: true })).toBeVisible();
    expect(unnamed()).toEqual([]);
    await userEvent.click(page.getByRole("button", { name: "Dismiss file error", exact: true }));

    // Removing the target skill deletes every identical copy while preserving unrelated quotes before and after it.
    const store = useComposerDraftStore.getState();
    const otherSkill = {
      text: "Keep this unrelated quote.",
      skill: {
        name: "other-skill",
        label: "Other skill",
        source: "Local file",
        path: "other.md",
        edited: false,
      },
    };
    const instrumentOffer = {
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
    };
    const unrelatedBefore = buildSkillReviewComment(otherSkill);
    const duplicateOne = buildSkillReviewComment(instrumentOffer);
    const duplicateTwo = buildSkillReviewComment(instrumentOffer);
    const unrelatedAfter = buildSkillReviewComment({
      ...otherSkill,
      text: "Keep this trailing quote too.",
    });
    const refText = (c: typeof unrelatedBefore) =>
      formatInlineContextReference(reviewCommentContextReference(c));
    store.addReviewComment(ref, unrelatedBefore, { appendReference: false });
    store.addReviewComment(ref, duplicateOne, { appendReference: false });
    store.addReviewComment(ref, duplicateTwo, { appendReference: false });
    store.addReviewComment(ref, unrelatedAfter, { appendReference: false });
    const basePrompt = `Start\n${refText(unrelatedBefore)}\n${refText(duplicateOne)}\n${refText(duplicateTwo)}\n${refText(unrelatedAfter)}`;
    store.setPrompt(ref, basePrompt);
    await see(removeButton).toBeVisible();
    await userEvent.click(removeButton);
    await see(addButton).toBeVisible();

    const remaining = store.getComposerDraft(ref)!;
    expect(remaining.reviewComments.map((c) => c.id)).toEqual([
      unrelatedBefore.id,
      unrelatedAfter.id,
    ]);
    expect(remaining.prompt).toBe(`Start\n${refText(unrelatedBefore)}\n${refText(unrelatedAfter)}`);
  },
);
