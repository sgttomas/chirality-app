import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { projectComposerContextForProvider } from "@t3tools/shared/composerContextReferences";
import { createMemoryHistory } from "@tanstack/react-router";
import type * as Context from "effect/Context";
import { Atom } from "effect/reactivity";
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
import { environmentCatalog } from "~/connection/catalog";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { buildMessageContext } from "~/lib/composerContextRecords";
import { useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { readDestination } from "./transfer";
import {
  CODEX_PROVIDER,
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";

const WAIT = { timeout: 10_000 };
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
const btn = (name: string) => page.getByRole("button", { name, exact: true });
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
  const environment = installFakeEnvironment([thread, threadWithHistory("alternate", 1)], {
    acceptCommands: true,
    providers: [CODEX_PROVIDER],
  });
  const path = `/${ENVIRONMENT_ID}/${thread.id}`;
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  return { environment, thread, ref, path, router };
}

async function openInstrument() {
  await userEvent.click(sidebarSkillsButton());
  await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
  await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
  await see(btn("Add to message")).toBeVisible();
}

function attachFile(target: ReturnType<typeof scopeThreadRef>, name: string) {
  const file = new File(["notes"], name, { type: "text/plain" });
  useComposerDraftStore.getState().addFiles(
    target,
    [{ type: "file", id: "att-" + name, name, mimeType: file.type, sizeBytes: file.size, file }],
    { appendReference: true },
  );
}

const comments = (ref: ReturnType<typeof scopeThreadRef>) =>
  useComposerDraftStore.getState().getComposerDraft(ref)?.reviewComments ?? [];

for (const [kind, keys] of [
  ["interior", "ABCD{ArrowLeft}{ArrowLeft}"],
  ["linebreaks", "My code{Shift>}{Enter}{Enter}{/Shift}"],
  ["space", "my text   "],
  ["middle before word", "My draft{Home}{ArrowRight}{ArrowRight}{ArrowRight}"],
] as const) {
  it("restores exact original draft on removal " + kind, { timeout: 25_000 }, async () => {
    const app = await openThread("rt-" + kind.replaceAll(" ", "-"));
    using _env = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(composer);
    await userEvent.keyboard(keys);
    const before = readComposerDraftPrompt(app.ref);

    await openInstrument();
    await userEvent.click(btn("Add to message"));
    await see(btn("Remove from message")).toBeVisible();
    const tagged = readComposerDraftPrompt(app.ref) ?? "";
    const projected = projectComposerContextForProvider({
      text: tagged,
      records:
        buildMessageContext({
          terminalContexts: [],
          reviewComments: [...comments(app.ref)],
          previewAnnotations: [],
        })?.records ?? [],
    });
    expect(projected).toContain("# Develop an instrument");

    await userEvent.click(btn("Remove from message"));
    await see(btn("Add to message")).toBeVisible();
    expect(comments(app.ref)).toHaveLength(0);
    expect(readComposerDraftPrompt(app.ref)).toBe(before);
  });
}

it(
  "preserves attachments, trailing words and closed code blocks while refusing open code blocks",
  { timeout: 35_000 },
  async () => {
    // Attachment before add, attachment after add, and words typed after add.
    {
      const app = await openThread("rt-attach-after");
      using _env = app.environment;
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
      await using _app = await render(<AppRoot router={app.router} />, { router: false });
      await see(composer).toBeVisible();
      attachFile(app.ref, "before.txt");
      await userEvent.click(composer);
      await userEvent.keyboard("{Control>}{End}{/Control}Lead text  ");
      const before = readComposerDraftPrompt(app.ref);
      await openInstrument();
      await userEvent.click(btn("Add to message"));
      await see(btn("Remove from message")).toBeVisible();
      await userEvent.click(composer);
      await userEvent.keyboard("{Control>}{End}{/Control} After words");
      attachFile(app.ref, "after.txt");
      await userEvent.click(btn("Remove from message"));
      await see(btn("Add to message")).toBeVisible();
      expect(comments(app.ref)).toHaveLength(0);
      const after = readComposerDraftPrompt(app.ref);
      expect(after).toContain(before);
      expect(after).toContain("After words");
      expect(
        useComposerDraftStore
          .getState()
          .getComposerDraft(app.ref)
          ?.files.map((item) => item.name),
      ).toEqual(["before.txt", "after.txt"]);
    }

    // Open code block refuses without touching the draft; closing it allows adding.
    {
      const app = await openThread("rt-fence");
      using _env = app.environment;
      using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
      await using _app = await render(<AppRoot router={app.router} />, { router: false });
      await see(composer).toBeVisible();
      const unclosed = "```js\nconst a = 42;";
      useComposerDraftStore.getState().setPrompt(app.ref, unclosed);
      await openInstrument();
      await userEvent.click(btn("Add to message"));
      await see(page.getByRole("alert")).toHaveTextContent(
        "Your message ends inside a code block. Close it, then add the skill.",
      );
      expect(comments(app.ref)).toHaveLength(0);
      expect(readComposerDraftPrompt(app.ref)).toBe(unclosed);

      const closed = `${unclosed}\n\`\`\``;
      useComposerDraftStore.getState().setPrompt(app.ref, closed);
      await userEvent.click(btn("Add to message"));
      await see(btn("Remove from message")).toBeVisible();
      expect(comments(app.ref)).toHaveLength(1);
      const projected = projectComposerContextForProvider({
        text: readComposerDraftPrompt(app.ref) ?? "",
        records:
          buildMessageContext({
            terminalContexts: [],
            reviewComments: [...comments(app.ref)],
            previewAnnotations: [],
          })?.records ?? [],
      });
      expect(projected).toContain("# Develop an instrument");
      await userEvent.click(btn("Remove from message"));
      await see(btn("Add to message")).toBeVisible();
      expect(comments(app.ref)).toHaveLength(0);
      expect(readComposerDraftPrompt(app.ref)).toBe(closed);
    }
  },
);

it("deduplicates across panel and full page and preserves an edited brief", { timeout: 30_000 }, async () => {
  const app = await openThread("rt-both");
  using _env = app.environment;
  using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  await userEvent.click(composer);
  await userEvent.keyboard("My words");
  await openInstrument();
  await userEvent.click(btn("Add to message"));
  await see(btn("Remove from message")).toBeVisible();

  await app.router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
  await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
  await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
  await userEvent.click(btn("To draft"));
  await userEvent.click(btn("Insert in draft"));
  await vi.waitFor(() => expect(page.getByRole("region", { name: "Draft from Skills" }).query()).toBeNull(), WAIT);
  expect(comments(app.ref)).toHaveLength(1);

  useRightPanelStore.getState().open(app.ref, "skills");
  await see(btn("Remove from message")).toBeVisible();
  await userEvent.click(btn("Remove from message"));
  await see(btn("Add to message")).toBeVisible();
  expect(comments(app.ref)).toHaveLength(0);
  expect(readComposerDraftPrompt(app.ref)).toBe("My words");

  // Edited plain-text brief survives removing a quoted second copy.
  useComposerDraftStore.getState().setPrompt(app.ref, "");
  await userEvent.click(btn("Brief"));
  await page.getByLabelText("Your steering").fill("Check my measurements");
  await userEvent.click(btn("Add brief to message"));
  await see(btn("Remove from message")).toBeVisible();
  await userEvent.click(composer);
  await userEvent.keyboard("{Home}Protected{ArrowLeft}{ArrowLeft}");
  const edited = readComposerDraftPrompt(app.ref);
  await userEvent.click(btn("Add brief to message"));
  await see(btn("Remove from message")).toBeVisible();
  expect(comments(app.ref)).toHaveLength(1);
  await userEvent.click(btn("Remove from message"));
  await see(btn("Add brief to message")).toBeVisible();
  expect(comments(app.ref)).toHaveLength(0);
  expect(readComposerDraftPrompt(app.ref)).toBe(edited);
});

for (const mode of ["panel add", "panel remove", "full-page confirm"] as const) {
  it("refuses a changed session before " + mode, { timeout: 25_000 }, async () => {
    const app = await openThread("rt-session-" + mode.replaceAll(" ", "-"));
    using _env = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(composer);
    await userEvent.keyboard("Keep this");
    if (mode === "full-page confirm") {
      await app.router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
      await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
      await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
      await userEvent.click(btn("To draft"));
      await see(btn("Insert in draft")).toBeVisible();
    } else {
      await openInstrument();
      if (mode === "panel remove") {
        await userEvent.click(btn("Add to message"));
        await see(btn("Remove from message")).toBeVisible();
      }
    }
    const before = readComposerDraftPrompt(app.ref);
    const starting = readDestination(app.ref, null)!;
    const gen = appAtomRegistry.get(environmentCatalog.sessionGenerationAtom(ENVIRONMENT_ID));
    const replacement = Atom.make(gen + 1);
    using _changed = vi
      .spyOn(environmentCatalog, "sessionGenerationAtom")
      .mockReturnValue(replacement);
    const latest = readDestination(app.ref, null)!;
    expect(latest.identity).not.toBe(starting.identity);
    expect(latest.label).toBe(starting.label);

    if (mode === "full-page confirm") await userEvent.click(btn("Insert in draft"));
    else if (mode === "panel remove") await userEvent.click(btn("Remove from message"));
    else await userEvent.click(btn("Add to message"));
    await see(page.getByRole("alert")).toBeVisible();
    expect(readComposerDraftPrompt(app.ref)).toBe(before);
  });
}

it("redraws the panel when the session changes so the next click succeeds", { timeout: 25_000 }, async () => {
  const session = Atom.make(1);
  vi.spyOn(environmentCatalog, "sessionGenerationAtom").mockReturnValue(session);
  try {
    const app = await openThread("rt-session-redraw");
    using _env = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await userEvent.click(composer);
    await userEvent.keyboard("Keep this");
    await openInstrument();
    appAtomRegistry.set(session, 2);
    await vi.waitFor(() => expect(appAtomRegistry.get(session)).toBe(2), WAIT);
    await userEvent.click(btn("Add to message"));
    await see(btn("Remove from message")).toBeVisible();
    expect(comments(app.ref)).toHaveLength(1);
  } finally {
    vi.restoreAllMocks();
  }
});
