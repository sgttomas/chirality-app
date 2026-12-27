import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CODE_FONT_SIZE, DEFAULT_INTERFACE_FONT_SIZE, DEFAULT_PROMPT_FONT_SIZE } from "@t3tools/contracts/settings";
import { MessageId, TurnItemId } from "@t3tools/contracts/baseSchemas";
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
  installCustomTheme,
  parseThemeFile,
  removeCustomTheme,
  THEME_FILE_VERSION,
} from "~/themePalette";
import { useThreadSelectionStore } from "~/threadSelectionStore";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { faintWords, read } from "./contrast";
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
  // Without the picture T3 draws behind the name of a development server.
  environmentIdentificationMode: "pill" as const,
};
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;
const find = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Nothing matches ${selector}`);
  return element;
};
const style = (selector: string) => getComputedStyle(find(selector));
const SAID =
  '[data-message-role="user"] > :not(:has([data-user-message-attribution])) > ' +
  "[data-user-message-bubble]";
const ANSWER = '[data-message-role="assistant"] .chat-markdown';

// Each question is long and stands under another. The first of them was sent by T3 itself, with
// more files than it shows at once.
function thread(turns: number) {
  const base = threadWithHistory("look", turns);
  const long = "Compare the two again with both units open on one day, and say who must agree.";
  const attachments = Array.from({ length: 5 }, (_, at) => ({
    type: "file" as const,
    id: `calc-${at}`,
    name: `calc-${at}.txt`,
    mimeType: "text/plain",
    sizeBytes: 100,
  }));
  const byT3 = { createdBy: "agent", creationSource: "server", attachments } as const;
  type Items = typeof base.items;
  return {
    ...base,
    items: base.items.flatMap((item, index): Items => {
      if (item.type !== "user_message") return [item];
      const id = `${item.id}-before`;
      return [
        {
          ...item,
          ...(index === 0 ? byT3 : {}),
          id: TurnItemId.make(id),
          messageId: MessageId.make(id),
          text: "A short one first.",
        },
        { ...item, ordinal: item.ordinal + 0.5, text: `${item.text} ${long} ${long}` },
      ];
    }),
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
    expect(said.backgroundColor).toBe(rgb(c.paper));
    expect(find(SAID).offsetLeft).toBe(0);
    expect(style(ANSWER).fontFamily).toContain("Chirality Plex Serif");
    expect(style("[data-testid='composer-editor']").fontFamily).toContain("Chirality Plex Sans");
    expect(style('[data-testid="sidebar-row-card"][aria-current]').backgroundImage).toContain(
      rgb(c.copper),
    );
    await vi.waitFor(() => expect(faintWords(4.5).faint).toEqual([]));
    expect(faintWords(4.5).words).toBeGreaterThan(20);
  }

  // The actions T3 keeps on a message and an answer are still there, by name and by keyboard.
  for (const name of ["Copy message", "Fork from this response", "Reply to this response"]) {
    const action = page.getByRole("button", { name }).last();
    await expect.element(action).toBeVisible();
    (action.element() as HTMLElement).focus();
    expect(document.activeElement).toBe(action.element());
  }
  // Each message keeps its actions in its own row, beside its words and under the pointer, long
  // or in a row and in either direction.
  const rows = [...document.querySelectorAll<HTMLElement>('[data-message-role="user"]')];
  expect(rows.length).toBeGreaterThan(2);
  const apart = (a: DOMRect, b: DOMRect) =>
    a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;
  using _direction = { [Symbol.dispose]: () => document.documentElement.removeAttribute("dir") };
  for (const direction of ["ltr", "rtl"]) {
    document.documentElement.dir = direction;
    for (const row of rows) {
      await userEvent.hover(row.querySelector("[data-user-message-body]")!);
      const actions = [
        ...row.querySelectorAll<HTMLElement>("[data-user-message-actions] button"),
      ].filter((button) => button.offsetWidth > 0);
      expect(actions.length).toBeGreaterThan(0);
      await vi.waitFor(() =>
        expect(getComputedStyle(actions[0]!.parentElement!).opacity).toBe("1"),
      );
      actions[0]!.scrollIntoView({ block: "nearest" });
      const words = row.querySelector("[data-user-message-bubble]")!.getBoundingClientRect();
      const lane = row.getBoundingClientRect();
      for (const action of actions) {
        const name = `${direction}: ${action.getAttribute("aria-label")}`;
        const box = action.getBoundingClientRect();
        expect(apart(box, words), name).toBe(true);
        expect(box.top, name).toBeGreaterThanOrEqual(lane.top);
        expect(box.bottom, name).toBeLessThanOrEqual(lane.bottom);
        const under = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        expect(action.contains(under), name).toBe(true);
      }
    }
  }
  // The files on a message T3 sent stay in view above its words, with who sent it.
  const more = page.getByRole("button", { name: /Show 2 more/ });
  await expect.element(more).toBeVisible();
  const sent = more.element().closest<HTMLElement>('[data-message-role="user"]')!;
  const files = more.element().parentElement!;
  expect(getComputedStyle(files).opacity).toBe("1");
  expect(files.getBoundingClientRect().bottom).toBeLessThanOrEqual(
    sent.querySelector("[data-user-message-body]")!.getBoundingClientRect().top,
  );
  expect(sent.textContent).toContain("Sent by T3 Code");
});

it("leaves T3's states and places in the list and the details", { timeout: 45000 }, async () => {
  using _environment = installFakeEnvironment([
    thread(1),
    threadWithHistory("other", 1),
    threadWithHistory("third", 1),
  ]);
  const router = await openThread();
  using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
  await using _app = await render(<AppRoot router={router} />, { router: false });
  await expect.element(page.getByText(/^look: question 0/)).toBeVisible();
  setAppearanceMode("light");
  const card = page.getByTestId("sidebar-row-card").filter({ hasText: "Thread other" });
  await expect.element(card).toBeVisible();
  const row = () => card.element() as HTMLElement;
  const away = () => userEvent.hover(find("[data-chat-header]"));

  // One of several threads selected.
  await away();
  const paint = () => read(getComputedStyle(row()).backgroundColor);
  await vi.waitFor(() => expect(paint()).toEqual(read("transparent")));
  await userEvent.click(row(), {
    modifiers: [/Mac/i.test(navigator.platform) ? "Meta" : "Control"],
  });
  await away();
  await vi.waitFor(() => expect(paint()).toEqual(read(FOLIO.light.wash)));
  useThreadSelectionStore.getState().clearSelection();

  // The thread the keyboard is on.
  await userEvent.keyboard("{Tab}");
  row().focus();
  expect(row().matches(":focus-visible")).toBe(true);
  const shadow = () => getComputedStyle(row()).boxShadow;
  const ring = () => / ?([^,]*\)|[^,]*) 0px 0px 0px 2px inset/.exec(shadow());
  await vi.waitFor(() => expect(read(ring()![1]!)).toEqual(read(FOLIO.light.copper)));

  // Details fill their side and still move down when T3 makes room above them.
  await vi.waitFor(() => find('[data-thread-details-panel="inline"][data-docked]'));
  const details = find('[data-thread-details-panel="inline"]');
  const canvas = find("[data-chat-canvas]").getBoundingClientRect();
  const place = () => details.getBoundingClientRect();
  expect([place().top, place().right, place().bottom]).toEqual([
    canvas.top,
    canvas.right,
    canvas.bottom,
  ]);
  details.style.top = `${Number.parseFloat(details.style.top) + 48}px`;
  await vi.waitFor(() => expect(place().top).toBe(canvas.top + 48));
  expect(place().bottom).toBe(canvas.bottom);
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

  // A theme of the person's own can give messages a surface and an ink of their own.
  const own = installCustomTheme(
    parseThemeFile({
      version: THEME_FILE_VERSION,
      name: "Ink",
      appearance: "light",
      colors: { canvas: "#ffffff", messageSurface: "#000000", messageForeground: "#ffffff" },
    }),
  );
  try {
    setTheme(own.id);
    await vi.waitFor(() => expect(read(style(SAID).backgroundColor)).toEqual(read("#000000")));
    expect(faintWords(4.5, find(SAID))).toMatchObject({ faint: [] });
  } finally {
    setTheme("system");
    removeCustomTheme(own.id);
  }
  expect(style(".ch-desk").backgroundColor).toBe(rgb(FOLIO.light.paper));
});
