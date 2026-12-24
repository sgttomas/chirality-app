import { getStandardThemeColors } from "@t3tools/shared/themeColors";
import type { ThemeAppearance, ThemeColors } from "@t3tools/shared/themePalettes";

/** Folio's values where T3 needs them in script. folio.css holds the same ones for the page. */
export const FOLIO = {
  light: {
    ground: "#f8f5ee",
    surface: "#fcfaf4",
    paper: "#fffdf8",
    ink: "#29231a",
    soft: "#5f584a",
    faint: "#6d6454",
    rule: "#e6e0d1",
    ruleStrong: "#d0c8b5",
    copper: "#99552f",
    wash: "#f1e5d6",
    action: "#33291d",
    actionInk: "#f6f0e2",
    sage: "#4d6650",
    slate: "#4d5c75",
    rose: "#8a5268",
    alert: "#9c3425",
  },
  dark: {
    ground: "#171511",
    surface: "#1c1a15",
    paper: "#211e18",
    ink: "#eae4d6",
    soft: "#b3aa97",
    faint: "#9d937e",
    rule: "#2f2b23",
    ruleStrong: "#474234",
    copper: "#d58c60",
    wash: "#322316",
    action: "#e8dcc1",
    actionInk: "#292216",
    sage: "#9fbb9c",
    slate: "#9cb0ce",
    rose: "#c795ac",
    alert: "#ffafa0",
  },
} as const satisfies Record<ThemeAppearance, Record<string, string>>;

function themeColors(appearance: ThemeAppearance): ThemeColors {
  const c = FOLIO[appearance];
  return {
    ...getStandardThemeColors(appearance),
    canvas: c.paper,
    chrome: c.surface,
    toolbar: c.surface,
    toolbarForeground: c.ink,
    toolbarBorder: c.rule,
    toolbarControl: c.paper,
    toolbarControlForeground: c.ink,
    toolbarControlHover: c.wash,
    surface: c.paper,
    surfaceRaised: c.paper,
    surfaceOverlay: c.paper,
    text: c.ink,
    textMuted: c.faint,
    border: c.rule,
    input: c.ruleStrong,
    focus: c.copper,
    accent: c.copper,
    accentForeground: c.paper,
    secondary: c.ground,
    secondaryForeground: c.ink,
    muted: c.ground,
    mutedForeground: c.faint,
    placeholder: c.faint,
    secondaryLabel: c.faint,
    iconMuted: c.faint,
    error: c.alert,
    errorForeground: c.alert,
    warning: c.copper,
    warningForeground: c.copper,
    warningSurface: c.wash,
    update: c.copper,
    updateForeground: c.copper,
    updateSurface: c.wash,
    accentSurface: c.wash,
    accentSurfaceForeground: c.ink,
    messageSurface: c.paper,
    messageForeground: c.ink,
    messageAction: c.action,
    messageActionForeground: c.actionInk,
    messageActionHover: c.ink,
    codeBackground: c.ground,
    codeForeground: c.ink,
    sidebar: c.ground,
    sidebarForeground: c.ink,
    sidebarMutedForeground: c.faint,
    sidebarControlSurface: c.surface,
    sidebarRowHover: c.surface,
    sidebarRowActive: c.wash,
    sidebarRowSelected: c.wash,
    sidebarBorder: c.rule,
    terminalBackground: c.paper,
    terminalForeground: c.ink,
    terminalCursor: c.copper,
  };
}

const COLORS = { light: themeColors("light"), dark: themeColors("dark") };

/**
 * The palette T3 measures, hands to an agent's pages and starts a new theme from. T3 compares
 * it by identity while rendering, so each appearance keeps one object.
 */
export const folioThemeColors = (appearance: ThemeAppearance): ThemeColors => COLORS[appearance];
