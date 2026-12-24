import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { startMainAppLocationTracking } from "~/components/sidebar/mainAppLocation";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/index.css";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import { readComposerDraftPrompt } from "../composerDraftStore";
import { blank, serialize } from "./encounter";
import {
  ENVIRONMENT_ID,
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

it(
  "takes the displayed brief from the actual desk to one unsent composer",
  { timeout: 45000 },
  async () => {
    const thread = threadWithHistory("practice", 1);
    using _environment = installFakeEnvironment([thread], {
      settings: { workflowsEnabled: false },
    });
    __setClientSettingsForTests({
      ...DEFAULT_CLIENT_SETTINGS,
      onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
    });
    const destination = { environmentId: ENVIRONMENT_ID, threadId: thread.id };
    const path = "/" + ENVIRONMENT_ID + "/" + thread.id;
    await page.viewport(1440, 880);
    const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
    await router.load();
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    const composer = page.getByTestId("composer-editor");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const link = (name: string) => page.getByRole("link", { name, exact: true });
    await expect.element(composer).toBeVisible();
    const before = [...dispatchedCommands()];
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await expect
      .element(page.getByRole("heading", { name: "What would you like to do?" }))
      .toBeVisible();
    await document.fonts.ready;
    const logo = link("Chirality home").element().querySelector("img");
    expect(logo?.getAttribute("src")).toBe("/chirality.svg");
    await logo!.decode();
    expect(logo!.naturalWidth).toBe(128);
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel handover");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await expect
      .element(page.getByRole("heading", { name: "Develop an instrument", exact: true }))
      .toBeVisible();
    await userEvent.click(button("Discover").first());
    await userEvent.click(page.getByRole("button", { name: /^Develop a method/ }).first());
    await expect
      .element(page.getByRole("heading", { name: "Develop a method", exact: true }))
      .toBeVisible();
    await userEvent.click(button("Project paths"));
    await userEvent.click(button("Make it in a spreadsheet"));
    await userEvent.click(button("Framework"));
    await expect.element(page.getByRole("heading", { name: "Framework matrix" })).toBeVisible();
    await userEvent.click(button("Discover").first());
    await userEvent.click(page.getByRole("button", { name: /^Develop my thinking/ }).first());
    await expect
      .element(page.getByRole("heading", { name: "Develop my thinking", exact: true }))
      .toBeVisible();
    await userEvent.click(button("Discover").first());
    await userEvent.click(page.getByRole("button", { name: /^Engineer the environment/ }).first());
    await expect
      .element(page.getByRole("heading", { name: "Engineer the environment" }))
      .toBeVisible();
    await expect.element(page.getByLabelText("The same request")).toHaveValue("");
    const saved = serialize({
      ...blank,
      name: "Second comparison",
      request: "Check the selected rows.",
      cue: "Use the first selection.",
      evidenceA: "Private finding",
    });
    const openCase = () =>
      userEvent.upload(
        page.getByLabelText("Open saved comparison"),
        new File([saved], "review.json", { type: "application/json" }),
      );
    await userEvent.click(button("Discover").first());
    await openCase();
    await userEvent.click(button("To draft").first());
    const offer = page.getByRole("region", { name: "Draft from Skills" });
    await expect.element(offer).toBeVisible();
    expect(offer.element().querySelector("pre")?.textContent).toBe("Check the selected rows.");
    expect(offer.element().textContent).not.toContain("Private finding");
    await userEvent.click(button("Cancel").last());
    expect(readComposerDraftPrompt(destination)).toBe("");
    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await userEvent.click(button("Start blank"));
    await userEvent.click(button("Replace case"));
    await page.getByLabelText("The same request").fill("Private comparison only");
    await userEvent.click(button("Brief"));
    const question = "I had to ask the agent to check the project practice first.";
    await page.getByLabelText("Your steering").fill(question);
    const pre = document.querySelector(".ch-preview pre")!;
    const reviewed = pre.textContent!;
    expect(reviewed.startsWith(question)).toBe(true);
    expect(reviewed).toContain("name: engineer-the-environment");
    expect(reviewed).not.toContain("Private comparison");
    await userEvent.click(button("To draft"));
    await expect.element(button("Insert in draft")).toBeVisible();
    expect(router.history.location.pathname).toBe(path);
    expect(readComposerDraftPrompt(destination)).toBe("");
    const region = page.getByRole("region", { name: "Draft from Skills" }).element();
    expect(region.querySelector("pre")?.textContent).toBe(reviewed);
    await userEvent.click(button("Insert in draft"));
    expect(readComposerDraftPrompt(destination)).toBe(reviewed);
    await expect.element(composer).toBeVisible();
    expect(composer.element().textContent?.slice(0, question.length)).toBe(question);

    await router.navigate({ to: "/workflows", search: { skills: true, env: ENVIRONMENT_ID } });
    await expect.element(page.getByLabelText("Your steering")).toHaveValue(question);
    await expect.element(button("To draft")).toBeVisible();
    await userEvent.click(button("Read"));
    const pane = document.querySelector(".ch-content")!;
    pane.scrollTop = 160;
    expect(pane.scrollTop).toBe(160);
    await userEvent.click(link("Workflows"));
    await expect.element(page.getByText("Workflows are off", { exact: true })).toBeVisible();
    await userEvent.click(link("Skills"));
    await vi.waitFor(() => expect(document.querySelector(".ch-content")?.scrollTop).toBe(160));
    await userEvent.click(button("Compare"));
    await expect
      .element(page.getByLabelText("The same request"))
      .toHaveValue("Private comparison only");
    await userEvent.click(button("Discover").first());
    await openCase();
    await userEvent.click(button("Replace case"));
    await expect
      .element(page.getByLabelText("The same request"))
      .toHaveValue("Check the selected rows.");
    expect(button("To draft").query()).toBeNull();
    await userEvent.click(button("Previous case"));
    await userEvent.click(button("Replace case"));
    await expect
      .element(page.getByLabelText("The same request"))
      .toHaveValue("Private comparison only");
    await userEvent.click(button("Back").last());
    await expect.element(composer).toBeVisible();
    expect(composer.element().textContent?.slice(0, question.length)).toBe(question);
    expect(router.history.location.pathname).toBe(path);
    expect(readComposerDraftPrompt(destination)).toBe(reviewed);
    expect(
      dispatchedCommands()
        .slice(before.length)
        .filter((c) => c.type !== "thread.visit"),
    ).toEqual([]);
  },
);
