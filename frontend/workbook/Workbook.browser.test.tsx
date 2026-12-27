import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { createMemoryHistory } from "@tanstack/react-router";
import * as Effect from "effect/Effect";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/components/files/FilePreviewPanel";
import "~/index.css";
import "./SkillPanel";
import { startMainAppLocationTracking } from "~/components/sidebar/mainAppLocation";
import { DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  PROJECT_ID,
  answerRpc,
  dispatchedCommands,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { pumpStation, writeBook, type Cells } from "./testBooks";

// Generous, as the whole suite can share a busy machine.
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
const bar = page.getByLabelText("Selected cells");
const contents = page.getByLabelText("Cell contents");
const changes = page.getByRole("region", { name: "Changes" });

/** A server holding the project's workbooks; `save` replaces one, as Excel does. */
function workbooks(files: Record<string, ArrayBuffer>) {
  const held = new Map(Object.entries(files));
  const revisions = new Map([...held.keys()].map((name) => [name, 1]));
  const list = answerRpc(WS_METHODS.projectsListEntries, () =>
    Effect.succeed({
      entries: [...held.keys(), "~$Pumps.xlsx", "notes.md"].map((path) => ({
        path,
        kind: "file",
      })),
      truncated: false,
    }),
  );
  const mint = answerRpc(WS_METHODS.assetsCreateUrl, (input: { resource: { path: string } }) => {
    const name = input.resource.path.split("/").at(-1)!;
    return Effect.succeed({
      relativeUrl: `/api/assets/token/${encodeURIComponent(name)}`,
      expiresAt: Date.now() + 3_600_000,
      fileRevision: String(revisions.get(name) ?? 0),
    });
  });
  const fetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    const name = /^\/api\/assets\/token\/(.+)$/.exec(url.pathname)?.[1];
    const book = name && held.get(decodeURIComponent(name));
    return book ? Promise.resolve(new Response(book.slice(0))) : fetch(input, init);
  };
  return {
    save: (name: string, book: ArrayBuffer) => {
      held.set(name, book);
      revisions.set(name, (revisions.get(name) ?? 0) + 1);
    },
    [Symbol.dispose]: () => {
      globalThis.fetch = fetch;
      list[Symbol.dispose]();
      mint[Symbol.dispose]();
    },
  };
}

async function openApp(id: string, path: string, acceptCommands = false) {
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  localStorage.setItem("t3code:preview-panel-width", "860");
  await page.viewport(1760, 1000);
  const thread = threadWithHistory(id, 1);
  const environment = installFakeEnvironment([thread], { acceptCommands });
  const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  return {
    environment,
    ref,
    router,
    open: () => useRightPanelStore.getState().openFile(ref, path),
  };
}
const texts = (rows: ReturnType<typeof page.getByRole>) =>
  rows.elements().map((row) => row.textContent);
const grid = (name: string) => page.getByRole("grid", { name });

it("shows a formula, quotes cells and lists what changed", { timeout: 90_000 }, async () => {
  const app = await openApp("workbook", "Pumps.xlsx");
  using _environment = app.environment;
  using files = workbooks({
    "Pumps.xlsx": await pumpStation({ flow: 155, saved: "2026-12-22T12:05:00Z" }),
    "Pumps rev A.xlsx": await pumpStation({ saved: "2026-12-14T12:05:00Z" }),
  });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  app.open();
  await see(grid("Basis")).toBeVisible();
  await see(bar).toHaveTextContent("A1");

  await userEvent.click(grid("Basis"), { position: { x: 120, y: 200 } });
  await userEvent.keyboard("{Control>}{Home}{/Control}");
  await see(bar).toHaveTextContent("A1");
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}");
  await see(bar).toHaveTextContent("B4");
  await see(contents).toHaveTextContent("155");
  // Row 8 is one merged cell, so passing it leaves the selection in column A.
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}");
  await see(bar).toHaveTextContent("B9");
  await see(contents).toHaveTextContent("=ROUNDUP(B4/B5,0)");

  await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
  await see(bar).toHaveTextContent("B9:B10");
  await userEvent.click(page.getByRole("button", { name: "Add to message" }));
  const quoted = () =>
    useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? [];
  await vi.waitFor(() => expect(quoted()).toHaveLength(1));
  await see(page.getByRole("button", { name: "Added to message" })).toBeVisible();
  await userEvent.click(page.getByRole("button", { name: "Added to message" }));
  expect(quoted()).toHaveLength(1);
  await see(page.getByRole("button", { name: "Add to message" })).toBeVisible();
  expect(quoted()[0]).toMatchObject({ filePath: "Pumps.xlsx", rangeLabel: "Basis!B9:B10" });
  expect(quoted()[0]!.diff).toMatchInlineSnapshot(`
    "Cell  Value  Formula
    B9    4      =ROUNDUP(B4/B5,0)
    B10   54.5   =SUM(Loads!F4:F8)"
  `);

  // Opening the unchanged file again, over two seconds later, is not another version of it.
  await new Promise((resolve) => setTimeout(resolve, 2_100));
  await userEvent.click(page.getByRole("button", { name: "Refresh workspace files" }));
  await see(bar).toHaveTextContent("A1");
  await userEvent.click(page.getByRole("button", { name: "Compare", exact: true }));
  await see(page.getByRole("menuitem", { name: "Pumps rev A.xlsx" })).toBeVisible();
  expect(texts(page.getByRole("menuitem"))).toEqual(["Pumps rev A.xlsx", "Choose a file…"]);
  await userEvent.click(page.getByRole("menuitem", { name: "Pumps rev A.xlsx" }));
  await see(changes.getByRole("heading", { name: "Entered 1" })).toBeVisible();
  const revision = /^Compared with Pumps rev A\.xlsx, saved Dec 14, 2026, /;
  await see(changes.getByRole("heading", { name: revision })).toBeVisible();
  expect(texts(changes.getByRole("listitem"))).toMatchInlineSnapshot(`
    [
      "Basis!B4Peak flow90→changed to155",
      "Basis!B9Duty pumps2→changed to4",
      "Basis!B10Connected load30.5→changed to54.5",
      "Loads!E4Duty pump2→changed to4",
      "Loads!F4Duty pump24.0→changed to48.0",
      "Loads!F10Total30.5→changed to54.5",
    ]
  `);

  await userEvent.click(changes.getByRole("button", { name: /Basis!B4/ }));
  await see(bar).toHaveTextContent("B4");
  await see(contents).toHaveTextContent("155was 90");
  await userEvent.click(changes.getByRole("button", { name: /Loads!F4/ }));
  await see(grid("Loads")).toBeVisible();
  await see(bar).toHaveTextContent("F4");
  await see(contents).toHaveTextContent("=C4*D4*E4was 24.0");
  await userEvent.click(page.getByRole("button", { name: "Add changes to message" }));
  await vi.waitFor(() => expect(quoted()).toHaveLength(2));
  expect(quoted()[1]).toMatchObject({
    rangeLabel: expect.stringMatching(/^changes since Pumps rev A\.xlsx, saved Dec 14, 2026, /),
  });
  expect(quoted()[1]!.diff).toMatchInlineSnapshot(`
    "Change        Cell       Label           Before  After
    Entered       Basis!B4   Peak flow       90      155
    Recalculated  Basis!B9   Duty pumps      2       4
    Recalculated  Basis!B10  Connected load  30.5    54.5
    Recalculated  Loads!E4   Duty pump       2       4
    Recalculated  Loads!F4   Duty pump       24.0    48.0
    Recalculated  Loads!F10  Total           30.5    54.5"
  `);

  // Coming back to an unchanged file leaves the viewer alone.
  const shown = grid("Loads").element();
  window.dispatchEvent(new Event("focus"));
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(grid("Loads").element()).toBe(shown);
  // Saved elsewhere while T3 was behind: the comparison follows, and the version before is kept.
  files.save("Pumps.xlsx", await pumpStation({ addedRow: true, saved: "2026-12-23T12:05:00Z" }));
  window.dispatchEvent(new Event("focus"));
  await see(changes.getByText("Added", { exact: true })).toBeVisible();
  expect(texts(changes.getByRole("listitem"))).toMatchInlineSnapshot(`
    [
      "Loads!7:7AddedL06, Trace heating, 2.5, 1, 1, 2.5",
      "Basis!B10Connected load30.5 (=SUM(Loads!F4:F8))→changed to33.0 (=SUM(Loads!F4:F9))",
      "Loads!F11Total30.5 (=SUM(F4:F8))→changed to33.0 (=SUM(F4:F9))",
    ]
  `);
  expect(quoted()[0]!.diff).toContain("B9    4 ");
  await userEvent.click(page.getByRole("button", { name: "Compare", exact: true }));
  await userEvent.click(page.getByRole("menuitem", { name: /^Previous save, Dec 22, 2026, / }));
  const saved = /^Compared with Pumps\.xlsx, saved Dec 22, 2026, /;
  await see(changes.getByRole("heading", { name: saved })).toBeVisible();
  await see(changes.getByText("Basis!B4Peak flow155→changed to90")).toBeVisible();
  await userEvent.click(page.getByRole("button", { name: "Stop comparing" }));
  await see(changes).not.toBeInTheDocument();

  // Formulas that only follow an inserted column are counted, and shown when asked for.
  files.save("Pumps.xlsx", await pumpStation({ addedColumn: true }));
  window.dispatchEvent(new Event("focus"));
  await userEvent.click(page.getByRole("button", { name: "Compare", exact: true }));
  await userEvent.click(page.getByRole("menuitem", { name: "Pumps rev A.xlsx" }));
  await see(changes.getByRole("heading", { name: "Entered 1" })).toBeVisible();
  const total = changes.getByText("=SUM(Loads!G4:G8)");
  await see(total).not.toBeVisible();
  const group = changes.getByRole("heading", { name: "References moved 6" });
  await see(group).toBeVisible();
  await userEvent.click(group);
  await see(total).toBeVisible();
});

it("shows the results a workbook was saved with", { timeout: 90_000 }, async () => {
  const app = await openApp("saved", "Manual.xlsx");
  using _environment = app.environment;
  // Saved under manual calculation, after its input moved on from 10.
  const book = (flow: number) =>
    writeBook({
      S: {
        ...{ A1: "Flow", B1: flow },
        ...{ A2: "Note", B2: { formula: 'IF(B1>99,"High","")', saved: "" } },
        ...{ A3: "Power", B3: { formula: "B1*2", saved: 20 } },
      },
    });
  using files = workbooks({ "Manual.xlsx": await book(12) });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  app.open();
  await see(grid("S")).toBeVisible();
  await userEvent.click(grid("S"), { position: { x: 120, y: 200 } });
  await userEvent.keyboard("{Control>}{Home}{/Control}{ArrowDown}{ArrowDown}{ArrowRight}");
  await see(contents).toHaveTextContent("=B1*2");
  await userEvent.click(page.getByRole("button", { name: "Add to message" }));
  const quoted = () =>
    useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? [];
  await vi.waitFor(() =>
    expect(quoted()[0]?.diff).toBe("Cell  Value  Formula\nB3    20     =B1*2"),
  );

  // Resizing a column has the engine calculate everything it can.
  const sheet = grid("S").element();
  const box = sheet.getBoundingClientRect();
  const edge = () => {
    for (let x = 40; x < 400; x += 1) {
      const at = { bubbles: true, clientX: box.left + x, clientY: box.top + 8 };
      sheet.dispatchEvent(new PointerEvent("pointermove", at));
      if ((sheet as HTMLElement).style.cursor === "col-resize") return x;
    }
    throw new Error("No column edge");
  };
  const before = edge() + 2;
  await userEvent.dragAndDrop(grid("S"), grid("S"), {
    sourcePosition: { x: before, y: 8 },
    targetPosition: { x: before + 60, y: 8 },
  });
  await vi.waitFor(() => expect(edge()).toBeGreaterThan(before + 40), WAIT);
  (sheet as HTMLElement).focus();
  await userEvent.keyboard("{ArrowUp}");
  await see(contents).toHaveTextContent('=IF(B1>99,"High","")');
  await userEvent.keyboard("{ArrowDown}");
  await see(contents).toHaveTextContent("=B1*2");
  using write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  await userEvent.keyboard("{Control>}c{/Control}");
  await vi.waitFor(() => expect(write).toHaveBeenCalledWith("20"), WAIT);
  await userEvent.click(page.getByRole("button", { name: "Add to message" }));
  await vi.waitFor(() => expect(quoted()).toHaveLength(2));
  expect(quoted()[1]!.diff).toBe(quoted()[0]!.diff);

  // The file gives no date, and its result still waits for somebody to calculate it.
  files.save("Manual.xlsx", await book(15));
  window.dispatchEvent(new Event("focus"));
  await compareWith("Previous save");
  const heading = "Compared with an earlier save of Manual.xlsx";
  await see(changes.getByRole("heading", { name: heading })).toBeVisible();
  await see(changes.getByRole("listitem")).toHaveTextContent("S!B1Flow12→changed to15");
});

it("sends the quoted cells with the message", { timeout: 90_000 }, async () => {
  const app = await openApp("send", "Pumps.xlsx", true);
  using _environment = app.environment;
  using _files = workbooks({ "Pumps.xlsx": await pumpStation() });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  app.open();
  await see(grid("Basis")).toBeVisible();
  await userEvent.click(grid("Basis"), { position: { x: 120, y: 200 } });
  await userEvent.keyboard("{Control>}{Home}{/Control}{ArrowDown}{ArrowDown}{ArrowDown}");
  await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
  await see(bar).toHaveTextContent("A4:B4");
  await userEvent.click(page.getByRole("button", { name: "Add to message" }));
  await userEvent.click(composer);
  await userEvent.keyboard("{Control>}{End}{/Control}Is this the peak flow?");
  // Opening the thread notes a visit. Nothing else goes out until the person sends.
  expect(dispatchedCommands().filter((command) => command.type !== "thread.visit")).toEqual([]);
  await userEvent.keyboard("{Enter}");
  const sent = () =>
    dispatchedCommands().find((command) => JSON.stringify(command).includes("the peak flow?"));
  await vi.waitFor(() => expect(sent()).toBeDefined(), WAIT);
  expect(sent()).toMatchObject({
    context: {
      records: [
        {
          kind: "review-comment",
          label: "Pumps.xlsx Basis!A4:B4",
          filePath: "Pumps.xlsx",
          rangeLabel: "Basis!A4:B4",
          diff: "Cell  Value\nA4    Peak flow\nB4    90",
        },
      ],
    },
  });
});

const compareWith = async (name: string) => {
  await userEvent.click(page.getByRole("button", { name: "Compare", exact: true }));
  await userEvent.click(page.getByRole("menuitem", { name }));
};
// T3 cuts a cell at 4,096 characters to show it, one of several limits on what it reads.
const long = (input: number) =>
  writeBook({ Notes: { A1: "word ".repeat(1_000) }, Inputs: { A1: "Flow", B1: input } });

it("refuses a workbook T3 shows only part of", { timeout: 90_000 }, async () => {
  const app = await openApp("partial", "Long.xlsx");
  using _environment = app.environment;
  using files = workbooks({ "Long.xlsx": await long(155), "Pumps.xlsx": await pumpStation() });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  app.open();
  await see(contents).toHaveTextContent(
    "T3 can read only part of this workbook, so its cells can’t be quoted or compared.",
  );
  await expect
    .element(page.getByRole("button", { name: "Add to message" }))
    .not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Compare" })).not.toBeInTheDocument();

  // The same limit on the other side: nothing it hides may read as unchanged.
  files.save("Long.xlsx", await pumpStation());
  files.save("Pumps.xlsx", await long(90));
  window.dispatchEvent(new Event("focus"));
  await see(contents).toHaveTextContent("Pump station");
  await compareWith("Pumps.xlsx");
  await see(changes.getByRole("alert")).toHaveTextContent(
    "T3 can read only part of Pumps.xlsx, so it was not compared.",
  );
});

it("follows a save in a thread nobody has sent yet", { timeout: 90_000 }, async () => {
  const app = await openApp("unsent", "Pumps.xlsx");
  using _environment = app.environment;
  using files = workbooks({
    "Pumps.xlsx": await pumpStation({ flow: 155 }),
    "Pumps rev A.xlsx": await pumpStation(),
  });
  const draft = DraftId.make("workbook-draft");
  const threadId = ThreadId.make("workbook-draft-thread");
  useComposerDraftStore
    .getState()
    .setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draft, { threadId });
  const router = getRouter(createMemoryHistory({ initialEntries: [`/draft/${draft}`] }));
  await router.load();
  await using _app = await render(<AppRoot router={router} />, { router: false });
  await see(composer).toBeVisible();
  useRightPanelStore.getState().openFile(scopeThreadRef(ENVIRONMENT_ID, threadId), "Pumps.xlsx");
  await see(grid("Basis")).toBeVisible();
  await compareWith("Pumps rev A.xlsx");
  await see(changes.getByText("Basis!B4Peak flow90→changed to155")).toBeVisible();
  const shown = grid("Basis").element();
  window.dispatchEvent(new Event("focus"));
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(grid("Basis").element()).toBe(shown);
  files.save("Pumps.xlsx", await pumpStation({ flow: 300 }));
  window.dispatchEvent(new Event("focus"));
  await see(changes.getByText("Basis!B4Peak flow90→changed to300")).toBeVisible();
});

it("reaches every change, and quotes only what was selected", { timeout: 90_000 }, async () => {
  const app = await openApp("many", "Now.xlsx");
  using _environment = app.environment;
  const inputs = (from: number): Cells =>
    Object.fromEntries(Array.from({ length: 501 }, (_, at) => [`B${at + 2}`, at + from]));
  using _files = workbooks({
    "Now.xlsx": await writeBook({ S: { A1: "OK", ...inputs(1_000) } }),
    "Old.xlsx": await writeBook({
      S: { A1: { formula: "Inputs!A1" }, ...inputs(1) },
      Inputs: { A1: "seen only in the other file" },
    }),
  });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  app.open();
  await see(grid("S")).toBeVisible();
  await userEvent.click(page.getByRole("button", { name: "Compare", exact: true }));
  await userEvent.click(page.getByRole("menuitem", { name: "Old.xlsx" }));
  await see(changes.getByRole("heading", { name: "Entered 502" })).toBeVisible();
  const last = changes.getByText("S!B502", { exact: true });
  await see(last).not.toBeInTheDocument();
  await userEvent.click(changes.getByRole("button", { name: "2 more" }));
  await see(last).toBeInTheDocument();

  await see(contents).toHaveTextContent("OKwas =Inputs!A1");
  await userEvent.click(page.getByRole("button", { name: "Add to message" }));
  const comments = () =>
    useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? [];
  await vi.waitFor(() => expect(comments()).toHaveLength(1), WAIT);
  expect(comments()[0]!.diff).toBe("Cell  Value\nA1    OK");
});

it(
  "preserves a workbook quote on skill removal and sends exactly the selected cells",
  { timeout: 60_000 },
  async () => {
    const app = await openApp("mixed", "Pumps.xlsx", true);
    using _env = app.environment;
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(app.router) };
    using _files = workbooks({ "Pumps.xlsx": await pumpStation() });
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    app.open();
    await see(grid("Basis")).toBeVisible();
    await userEvent.click(grid("Basis"), { position: { x: 120, y: 200 } });
    await userEvent.keyboard("{Control>}{Home}{/Control}{ArrowDown}{ArrowDown}{ArrowDown}");
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    await see(bar).toHaveTextContent("A4:B4");
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    const draft = () => useComposerDraftStore.getState().getComposerDraft(app.ref)!;
    const original = draft().reviewComments[0]!;
    await userEvent.click(composer);
    await userEvent.keyboard("{Control>}{End}{/Control}Is this the peak flow?");
    const before = draft().prompt;
    useRightPanelStore.getState().open(app.ref, "skills");
    await page.getByLabelText("Find a skill", { exact: true }).fill("Excel");
    await userEvent.click(page.getByRole("button", { name: /^Develop an instrument/ }).first());
    await userEvent.click(page.getByRole("button", { name: "Add to message", exact: true }));
    await see(page.getByRole("button", { name: "Remove from message", exact: true })).toBeVisible();
    expect(draft().reviewComments).toHaveLength(2);
    await userEvent.click(page.getByRole("button", { name: "Remove from message", exact: true }));
    await see(page.getByRole("button", { name: "Add to message", exact: true })).toBeVisible();
    expect(draft().reviewComments).toEqual([original]);
    expect(draft().prompt).toBe(before);
    await userEvent.click(composer);
    await userEvent.keyboard("{Enter}");
    const sent = () =>
      dispatchedCommands().find((command) => JSON.stringify(command).includes("the peak flow?"));
    await vi.waitFor(() => expect(sent()).toBeDefined(), WAIT);
    expect(sent()).toMatchObject({
      context: {
        records: [
          {
            kind: "review-comment",
            filePath: "Pumps.xlsx",
            rangeLabel: "Basis!A4:B4",
            diff: "Cell  Value\nA4    Peak flow\nB4    90",
          },
        ],
      },
    });
  },
);

it("distinguishes previous saves in the same minute", { timeout: 45_000 }, async () => {
  const path = "Fast.xlsx";
  const app = await openApp("fast-saves", path);
  using _environment = app.environment;
  const book = (value: number, saved: string) => writeBook({ Flow: { A1: value } }, { saved });
  using files = workbooks({ [path]: await book(1, "2026-12-21T12:34:01Z") });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  app.open();
  await see(contents).toHaveTextContent("1");

  const previous = async (value: number, saved: string) => {
    files.save(path, await book(value, saved));
    window.dispatchEvent(new Event("focus"));
    await see(contents).toHaveTextContent(String(value));
    await userEvent.click(page.getByRole("button", { name: "Compare", exact: true }));
    await userEvent.click(page.getByRole("menuitem", { name: /^Previous save/ }));
    await see(changes.getByRole("listitem")).toHaveTextContent(
      `Flow!A1${value - 1}→changed to${value}`,
    );
    const heading = changes.getByRole("heading", { name: /^Compared with/ });
    await see(heading).toBeVisible();
    return heading.element().textContent;
  };
  const first = await previous(2, "2026-12-21T12:34:59Z");
  await userEvent.click(page.getByRole("button", { name: "Stop comparing" }));
  const second = await previous(3, "2026-12-14T12:34:59Z");
  expect(second).not.toBe(first);
});
