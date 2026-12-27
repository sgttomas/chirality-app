import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { AuthStandardClientScopes } from "@t3tools/contracts/auth";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { createMemoryHistory } from "@tanstack/react-router";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { expect, it, vi } from "vite-plus/test";
import { cdp, page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/components/workflows/WorkflowsPage";
import { startMainAppLocationTracking } from "~/components/sidebar/mainAppLocation";
import { useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import "~/index.css";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  answerRpc,
  dispatchedCommands,
  installFakeEnvironment,
  threadWithHistory,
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

const source = "const first = 1;\nconst second = 2;\n";
const problem = "The workflow engine did not start: example";
const button = (name: string) => page.getByRole("button", { name, exact: true });
const wait = { timeout: 15_000 };

// This suite gets its own client session. Leave filesystem read and the composer
// available, removing just the scope T3 requires to edit definitions.
function readOnlySession() {
  const transport = globalThis.fetch;
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const reply = await transport(input, init);
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (url.origin !== location.origin || url.pathname !== "/api/auth/session") return reply;
    return Response.json({
      ...(await reply.json()),
      scopes: AuthStandardClientScopes.filter((scope) => scope !== "terminal:operate"),
    });
  });
}

async function selectSecond() {
  const row = await vi.waitFor(() => {
    const line = document
      .querySelector("diffs-container")
      ?.shadowRoot?.querySelector('[data-line="2"]');
    expect(line?.textContent).toContain("second");
    return line!;
  }, wait);
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node && !node.textContent?.includes("second")) node = walker.nextNode();
  if (!node) throw new Error("Missing identifier");
  const start = node.textContent!.indexOf("second");
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + 6);
  const rect = range.getBoundingClientRect();
  const frame = window.frameElement?.getBoundingClientRect();
  const mouse = (type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number) =>
    cdp().send("Input.dispatchMouseEvent", {
      type,
      x: x + (frame?.left ?? 0),
      y: rect.top + rect.height / 2 + (frame?.top ?? 0),
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
    });
  await mouse("mousePressed", rect.left + 1);
  await mouse("mouseMoved", rect.right - 1);
  await mouse("mouseReleased", rect.right - 1);
  await vi.waitFor(() => expect(document.getSelection()?.toString()).toBe("second"));
}

for (const mode of ["passage", "outside", "collapsed"] as const) {
  const selected = mode === "passage";
  const scenario = selected
    ? "only the selected read-only identifier"
    : `the file with its definition-set failure (${mode} selection)`;
  it(`copies and inserts ${scenario}`, { timeout: 45_000 }, async () => {
    const thread = threadWithHistory("read-only-" + mode, 1);
    using _env = installFakeEnvironment([thread], { settings: { workflowsEnabled: true } });
    using _session = readOnlySession();
    using _runs = answerRpc(WS_METHODS.workflowsSubscribe, () =>
      Stream.make({ workflows: [], runs: [], questions: [] }),
    );
    using _files = answerRpc(WS_METHODS.workflowsGetDefinition, () =>
      Effect.succeed({
        directory: "/example",
        single: true,
        files: [{ name: "inspection.ts", source, workflows: [], problems: [] }],
        problems: [{ message: problem }],
        problem,
        revision: 1,
      }),
    );
    const mutations: string[] = [];
    using handlers = new DisposableStack();
    for (const method of [
      WS_METHODS.workflowsSaveDefinition,
      WS_METHODS.workflowsDeleteDefinition,
      WS_METHODS.workflowsAnswer,
      WS_METHODS.workflowsResume,
      WS_METHODS.workflowsCancel,
      WS_METHODS.serverUpdateSettings,
    ]) {
      handlers.use(
        answerRpc(method, () => {
          mutations.push(method);
          return Effect.never;
        }),
      );
    }
    __setClientSettingsForTests({
      ...DEFAULT_CLIENT_SETTINGS,
      onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
    });
    await page.viewport(1440, 900);
    const router = getRouter(
      createMemoryHistory({ initialEntries: ["/" + ENVIRONMENT_ID + "/" + thread.id] }),
    );
    await router.load();
    using _history = { [Symbol.dispose]: startMainAppLocationTracking(router) };
    await using _app = await render(<AppRoot router={router} />, { router: false });
    await expect.element(page.getByTestId("composer-editor"), wait).toBeVisible();
    await userEvent.click(page.getByRole("link", { name: "Workflows", exact: true }));
    await userEvent.click(button("Definitions").first());
    await userEvent.click(page.getByRole("button", { name: /inspection\.ts/ }));
    await expect.element(page.getByText("Read-only", { exact: true }), wait).toBeVisible();
    const error = page.getByText(problem, { exact: true });
    await expect.element(error).toBeVisible();
    using write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    if (mode === "outside") {
      document.getSelection()!.selectAllChildren(error.element());
      expect(document.getSelection()?.toString()).toBe(problem);
    } else {
      await selectSecond();
      if (mode === "collapsed") document.getSelection()!.collapseToEnd();
    }
    await userEvent.click(button("Copy"));
    const copied = write.mock.calls[0]?.[0];
    if (selected) expect(document.getSelection()?.toString()).toBe("second");
    await userEvent.click(button("Add to message"));
    await expect.element(button("Insert in draft"), wait).toBeEnabled();
    await userEvent.click(button("Insert in draft"));
    const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
    const comment = useComposerDraftStore.getState().getComposerDraft(ref)!.reviewComments[0]!;
    expect(copied).toBe(comment.text + "\n\n" + comment.diff);
    expect(comment.diff).toBe(selected ? "second" : source);
    if (selected) {
      expect(comment.rangeLabel).toBe("L2");
      expect(copied).toContain("L2");
      expect(copied).not.toContain("first");
    }
    expect(comment.text).toContain("file on disk");
    expect(comment.text).toContain("Load errors");
    expect(mutations).toEqual([]);
    expect(dispatchedCommands().filter((command) => command.type !== "thread.visit")).toEqual([]);
  });
}
