import { createMemoryHistory } from "@tanstack/react-router";
import {
  DEFAULT_CODE_FONT_SIZE,
  DEFAULT_INTERFACE_FONT_SIZE,
  DEFAULT_PROMPT_FONT_SIZE,
} from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { startMainAppLocationTracking } from "~/components/sidebar/mainAppLocation";
import { applyAppearanceFontVariables } from "~/appearanceFonts";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/index.css";
import "./look.css";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { FOLIO } from "./palette";

vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (original) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    original<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const SETTINGS = {
  ...DEFAULT_CLIENT_SETTINGS,
  onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
};
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;
const find = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Nothing matches ${selector}`);
  return element;
};
const style = (selector: string) => getComputedStyle(find(selector));
const SAID = '[data-message-role="user"] [data-user-message-bubble]';
const ANSWER = '[data-message-role="assistant"] .chat-markdown';

function thread(turns: number) {
  const base = threadWithHistory("look", turns);
  const long = "Compare the two again with both units open on the same day, and say who has to agree.";
  return {
    ...base,
    items: base.items.map((item) =>
      item.type === "user_message" ? { ...item, text: `${item.text} ${long} ${long}` } : item,
    ),
  };
}

async function openThread() {
  __setClientSettingsForTests(SETTINGS);
  await page.viewport(1440, 880);
  const router = getRouter(createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/look`] }));
  await router.load();
  return router;
}

afterEach(() => {
  setTheme("system");
  setAppearanceMode("system");
  __setClientSettingsForTests(SETTINGS);
});

it("draws the thread list and the conversation in light and dark", { timeout: 45000 }, async () => {
  using _environment = installFakeEnvironment([thread(2)]);
  const router = await openThread();
  using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
  await using _app = await render(<AppRoot router={router} />, { router: false });
  await expect.element(page.getByText(/^look: question 1/)).toBeVisible();

  for (const appearance of ["light", "dark"] as const) {
    const c = FOLIO[appearance];
    setAppearanceMode(appearance);
    await vi.waitFor(() => expect(style(ANSWER).color).toBe(rgb(c.ink)));
    expect(style("[data-app-sidebar]").getPropertyValue("--sidebar").trim()).toBe(c.ground);

    // What the person said is a line across the page, not a bubble.
    const said = style(SAID);
    expect(said.borderInlineStartColor).toBe(rgb(c.copper));
    expect(said.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(find(SAID).offsetLeft).toBe(0);
    expect(style(ANSWER).fontFamily).toContain("Chirality Plex Serif");
    expect(style("[data-testid='composer-editor']").fontFamily).toContain("Chirality Plex Sans");
    expect(style('[data-testid="sidebar-row-card"][aria-current]').boxShadow).toContain(
      rgb(c.copper),
    );
  }

  // The actions T3 keeps on a message and an answer are still there, by name and by keyboard.
  for (const name of ["Copy message", "Fork from this response", "Reply to this response"]) {
    const action = page.getByRole("button", { name }).last();
    await expect.element(action).toBeVisible();
    (action.element() as HTMLElement).focus();
    expect(document.activeElement).toBe(action.element());
  }
  // A long message leaves room for its time and, once pointed at, for its actions.
  const row = find(SAID).closest<HTMLElement>("[data-message-role]")!;
  const actions = [...row.querySelectorAll<HTMLElement>('[data-slot="button"]')];
  expect(actions.length).toBeGreaterThan(1);
  await userEvent.hover(row);
  await vi.waitFor(() => expect(getComputedStyle(actions[0]!.parentElement!).opacity).toBe("1"));
  const words = find(SAID).getBoundingClientRect();
  expect(words.height).toBeGreaterThan(30);
  for (const action of actions)
    expect(action.getBoundingClientRect().left).toBeGreaterThanOrEqual(words.right);
});

it("gives way to a theme and a font the person has chosen", { timeout: 45000 }, async () => {
  using _environment = installFakeEnvironment([thread(1)]);
  const router = await openThread();
  using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
  await using _app = await render(<AppRoot router={router} />, { router: false });
  await expect.element(page.getByText(/^look: question 0/)).toBeVisible();
  setAppearanceMode("light");
  // T3 writes a chosen font on the root, for reading as well as for the controls.
  const choose = (sans: string, sizeInterface: number) =>
    applyAppearanceFontVariables(document.documentElement, {
      sans,
      code: "",
      composer: "",
      sizeInterface,
      sizePrompt: DEFAULT_PROMPT_FONT_SIZE,
      sizeCode: DEFAULT_CODE_FONT_SIZE,
      smoothing: false,
      separate: false,
    });
  const size = () => Number.parseFloat(style(ANSWER).fontSize);
  const before = size();
  choose("Courier New", DEFAULT_INTERFACE_FONT_SIZE + 2);
  for (const place of ["body", "[data-app-sidebar]", ANSWER])
    expect(style(place).fontFamily, place).toMatch(/^"?Courier New/);
  expect(size()).toBeGreaterThan(before);
  choose("", DEFAULT_INTERFACE_FONT_SIZE);
  expect(style(ANSWER).fontFamily).toMatch(/^"?Chirality Plex Serif/);
  expect(size()).toBe(before);

  const root = () => getComputedStyle(document.documentElement);
  const names = ["--background", "--sidebar", "--foreground", "--ring", "--border", "--primary"];
  const values = () => names.map((name) => root().getPropertyValue(name).trim());
  await vi.waitFor(() => expect(root().getPropertyValue("--background").trim()).toBe("#fffdf8"));
  const folio = values();

  setTheme("grove");
  await vi.waitFor(() => expect(document.documentElement.dataset.themeId).toBe("grove"));
  const grove = values();
  for (const [index, value] of grove.entries()) expect(value, names[index]).not.toBe(folio[index]);
  expect(root().getPropertyValue("--color-indigo-600")).not.toContain(FOLIO.light.copper);
  // The marks remain and take the chosen theme's colour.
  expect(style(SAID).borderInlineStartWidth).toBe("2px");
  expect(style(SAID).borderInlineStartColor).not.toBe(rgb(FOLIO.light.copper));

  await userEvent.click(page.getByText("Skills", { exact: true }).first());
  await expect.element(page.getByRole("searchbox").first()).toBeVisible();
  const desk = style(".ch-desk");
  expect(desk.getPropertyValue("--sheet").trim()).toBe(grove[0]);
  expect(desk.backgroundColor).not.toBe(rgb(FOLIO.light.paper));

  setTheme("system");
  await vi.waitFor(() => expect(values()).toEqual(folio));
  expect(style(".ch-desk").backgroundColor).toBe(rgb(FOLIO.light.paper));
});
