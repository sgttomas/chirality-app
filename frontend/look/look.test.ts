import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { resolveSidebarRowLayout as resolveInT3 } from "@t3tools/client-runtime/thread-row-layout";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { STANDARD_THEME_CARDS } from "../components/settings/ThemePreviewCircles";
import { getStandardThemeColors } from "../themePalette";
import { FOLIO } from "./palette";
import {
  DEFAULT_SIDEBAR_ROW_LAYOUT,
  isDefaultSidebarRowLayout,
  resolveSidebarRowLayout,
  storedSidebarRowLayout,
} from "./rowLayout";

const sheet = readFileSync(new URL("./folio.css", import.meta.url), "utf8");
const [light = "", dark = ""] = sheet.split(":root.dark");
const read = (part: string) =>
  Object.fromEntries(
    [...part.matchAll(/--folio-([a-z-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [
      name!.replace(/-(.)/g, (_, letter: string) => letter.toUpperCase()),
      value!,
    ]),
  );
const page = { light: read(light), dark: read(dark) };

const channel = (hex: string, at: number) => {
  const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) =>
  0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].toSorted((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
};

describe.each(["light", "dark"] as const)("the %s look", (appearance) => {
  it("reads on every surface it stands on", () => {
    const c = page[appearance];
    const pairs: Array<[string, string]> = [["actionInk", "action"]];
    for (const surface of ["ground", "surface", "paper", "wash"])
      for (const text of ["ink", "soft", "faint", "copper", "sage", "slate", "rose", "alert"])
        pairs.push([text, surface]);
    const poor = pairs
      .map(([text, surface]) => [text, surface, contrast(c[text]!, c[surface]!)] as const)
      .filter(([, , ratio]) => ratio < 4.5);
    expect(poor).toEqual([]);
  });

  it("gives T3's scripts the values on the page, as one object", () => {
    expect(page[appearance]).toMatchObject(FOLIO[appearance]);
    // T3 reads this while rendering and renders again whenever it is a different object.
    expect(getStandardThemeColors(appearance)).toBe(getStandardThemeColors(appearance));
    expect(getStandardThemeColors(appearance).canvas).toBe(FOLIO[appearance].paper);
  });
});

it("names the default theme after the application", () => {
  expect(STANDARD_THEME_CARDS.map((card) => card.label)).toEqual(["Chirality"]);
});

describe("a thread's row", () => {
  const ids = (line: ReadonlyArray<{ readonly id: string }>) => line.map((token) => token.id);

  it("starts with the title and its state, then the project", () => {
    expect(DEFAULT_CLIENT_SETTINGS.sidebarRowLayout).toEqual({});
    const row = resolveSidebarRowLayout(DEFAULT_CLIENT_SETTINGS.sidebarRowLayout);
    expect(ids(row.top)).toEqual(["title", "spacer", "time"]);
    expect(ids(row.middle).slice(0, 2)).toEqual(["projectIcon", "projectName"]);
    expect(row.bottom).toEqual([]);
    expect(isDefaultSidebarRowLayout(row)).toBe(true);
    expect(storedSidebarRowLayout(DEFAULT_SIDEBAR_ROW_LAYOUT)).toEqual({});
  });

  it("reads the arrangement a person made as T3 does", () => {
    const mine = { top: ["projectName", "time"], middle: ["title:wrap"], bottom: ["branch:wide"] };
    const row = resolveSidebarRowLayout(mine);
    expect(row).toEqual(resolveInT3(mine));
    expect(ids(row.top).slice(0, 2)).toEqual(["projectName", "time"]);
    expect(isDefaultSidebarRowLayout(row)).toBe(false);
    expect(resolveSidebarRowLayout(storedSidebarRowLayout(row))).toEqual(row);
    // Choosing T3's own arrangement is a choice too.
    const theirs = resolveInT3({});
    expect(resolveSidebarRowLayout(storedSidebarRowLayout(theirs))).toEqual(theirs);
  });
});
