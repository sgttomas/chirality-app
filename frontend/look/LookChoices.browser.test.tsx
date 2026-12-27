import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { afterEach, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { applyAppearanceFontVariables, type AppearanceFontPreferences } from "~/appearanceFonts";
import { ProjectFavicon } from "~/components/ProjectFavicon";
import { applyThemePalette } from "~/themePalette";
import "~/index.css";
import "./look.css";
import { render } from "../../test/render";
import { FOLIO } from "./palette";
import { SkillDesk } from "./SkillDesk";

const STANDARD: AppearanceFontPreferences = {
  sans: "",
  code: "",
  composer: "",
  sizeInterface: 16,
  sizePrompt: 14,
  sizeCode: 13,
  smoothing: false,
  separate: false,
};
const fonts = (chosen: Partial<AppearanceFontPreferences>) =>
  applyAppearanceFontVariables(document.documentElement, { ...STANDARD, ...chosen });
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ")})`;

afterEach(() => {
  applyThemePalette("system", "light");
  fonts({});
});

it("keeps initials someone chose, and generated ones that stand alone", async () => {
  const project = {
    environmentId: EnvironmentId.make("demo"),
    workspaceRoot: "/workspace/demo",
    title: "demo",
    faviconPath: null,
  };
  const chosen = { kind: "monogram", text: "QA", color: "blue" } as const;
  const name = <span data-default-row-project="">demo</span>;
  await using screen = await render(
    <>
      <div data-sidebar-row="chosen">
        <ProjectFavicon project={{ ...project, projectIcon: chosen }} />
        {name}
      </div>
      <div data-sidebar-row="named">
        <ProjectFavicon project={{ ...project, projectIcon: null }} />
        {name}
      </div>
      <div data-sidebar-row="alone">
        <ProjectFavicon project={{ ...project, projectIcon: null }} />
        <span className="truncate text-secondary-label">2h</span>
      </div>
    </>,
  );
  const width = (row: string) =>
    screen.container
      .querySelector(`[data-sidebar-row="${row}"] [data-slot="project-monogram"]`)!
      .getBoundingClientRect().width;
  expect(width("chosen")).toBeGreaterThan(0);
  expect(width("named")).toBe(0);
  expect(width("alone")).toBeGreaterThan(0);
});

it("carries a chosen theme, fonts and size into Skills", { timeout: 20000 }, async () => {
  await page.viewport(1200, 800);
  await using screen = await render(
    <div style={{ height: 720 }}>
      <SkillDesk />
    </div>,
  );
  const at = (selector: string) => getComputedStyle(screen.container.querySelector(selector)!);
  const size = () => Number.parseFloat(at(".ch-desk").fontSize);
  const before = size();
  expect(at(".ch-desk h1").fontFamily).toMatch(/^"?Chirality Plex Serif/);
  expect(at(".ch-desk").backgroundColor).toBe(rgb(FOLIO.light.paper));

  applyThemePalette("grove", "light");
  fonts({ sans: "Courier New", code: "Menlo", sizeInterface: 20 });
  expect(size()).toBeCloseTo((before * 20) / 16, 1);
  expect(at(".ch-desk h1").fontFamily).toMatch(/^"?Courier New/);
  await userEvent.click(screen.getByText("Engineer the environment", { exact: true }).first());
  await expect.poll(() => screen.container.querySelector(".ch-a header")).not.toBeNull();
  expect(at("footer").fontFamily).toMatch(/^"?Menlo/);
  // No Folio value is left in anything the desk names.
  const desk = at(".ch-desk");
  const named = "ground sheet ink secondary-ink faint rule strong brand soft rust sage slate rose";
  const folio = new Set<string>(Object.values(FOLIO.light));
  for (const name of [...named.split(" "), "focus", "ch-alert"])
    expect(folio.has(desk.getPropertyValue(`--${name}`).trim()), name).toBe(false);

  applyThemePalette("system", "light");
  fonts({});
  expect(size()).toBe(before);
  expect(at(".ch-desk").backgroundColor).toBe(rgb(FOLIO.light.paper));
});
