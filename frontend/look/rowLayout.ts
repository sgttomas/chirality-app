import {
  isDefaultSidebarRowLayout as isDefault,
  resolveSidebarRowLayout as resolve,
  storedSidebarRowLayout as store,
} from "@t3tools/client-runtime/thread-row-layout";

/** A thread's title and state, then its project and what it is using. */
const FOLIO_ROW: NonNullable<Parameters<typeof resolve>[1]> = {
  // T3 writes the state in place of the time.
  top: ["title", "spacer", "time"],
  middle: [
    "projectIcon",
    "projectName",
    "spacer",
    "environment:compact",
    "terminals",
    "subagents",
    "pullRequest",
    "issues",
    "agents",
  ],
  bottom: [],
  hidden: ["branch:wide"],
};

type Stored = Parameters<typeof resolve>[0];
const arranged = (stored: Stored) =>
  (["top", "middle", "bottom", "hidden"] as const).some((line) => stored[line]?.length);

// T3 completes an arranged row from its own default, so a person's row reads as it does there.
export const resolveSidebarRowLayout = (stored: Stored) =>
  arranged(stored) ? resolve(stored) : resolve(stored, FOLIO_ROW);
export const isDefaultSidebarRowLayout = (layout: Parameters<typeof isDefault>[0]) =>
  isDefault(layout, FOLIO_ROW);
export const storedSidebarRowLayout = (layout: Parameters<typeof store>[0]) =>
  store(layout, FOLIO_ROW);
export const DEFAULT_SIDEBAR_ROW_LAYOUT = resolveSidebarRowLayout({});
