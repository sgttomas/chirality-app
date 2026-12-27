import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { NodeId, RuntimeRequestId, TurnItemId } from "@t3tools/contracts/baseSchemas";
import { OrchestrationMessageContext } from "@t3tools/contracts/composerContext";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { createMemoryHistory } from "@tanstack/react-router";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/components/files/FilePreviewPanel";
import "~/index.css";
import {
  COMPOSER_DRAFT_STORAGE_KEY,
  composerTargetKey,
  queuedRunEditDraftId,
  readComposerDraftPrompt,
  useComposerDraftStore,
} from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { buildMessageContext } from "~/lib/composerContextRecords";
import { useRightPanelStore } from "~/rightPanelStore";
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
import { addDocumentQuote } from "./documentQuote";
import { resolveDocumentBoundary } from "./documentPassage";
import { makeMultiPageDocx, makeMultiPagePdf, makePdf } from "./testDocs";

const WAIT = { timeout: 15_000 };
const see = (target: Parameters<typeof expect.element>[0]) => expect.element(target, WAIT);

const hook = vi.hoisted(() => ({
  failPage: 0,
  gatePage: 0,
  gate: Promise.resolve(),
  holdWordLayout: false,
  wordLayoutGate: Promise.resolve(),
}));

vi.mock(import("pdfjs-dist/build/pdf.worker.min.mjs?url"), async () => {
  const { default: source } = await import("pdfjs-dist/build/pdf.worker.min.mjs?raw");
  return { default: URL.createObjectURL(new Blob([source], { type: "text/javascript" })) };
});

vi.mock(import("~/components/files/pdfDocument"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    openPdf: (bytes: ArrayBuffer) => {
      const task = actual.openPdf(bytes);
      const promise = task.promise.then((doc) => {
        const getPage = doc.getPage.bind(doc);
        doc.getPage = async (num: number) => {
          const p = await getPage(num);
          if (Object.hasOwn(p, "__docHooked")) return p;
          const orig = p.getTextContent.bind(p);
          const origStream = p.streamTextContent.bind(p);
          Object.defineProperty(p, "__docHooked", { value: true });
          p.getTextContent = async (params?: Parameters<typeof orig>[0]) => {
            if (num === hook.gatePage) await hook.gate;
            if (num === hook.failPage) throw new Error("Simulated PDF read failure");
            return orig(params);
          };
          p.streamTextContent = (params?: Parameters<typeof origStream>[0]) => {
            if (num !== hook.gatePage) return origStream(params);
            const gate = hook.gate;
            return new ReadableStream({
              async start(controller) {
                await gate;
                const reader = origStream(params).getReader();
                try {
                  while (true) {
                    const chunk = await reader.read();
                    if (chunk.done) break;
                    controller.enqueue(chunk.value);
                  }
                  controller.close();
                } catch (err) {
                  controller.error(err);
                }
              },
            });
          };
          return p;
        };
        return doc;
      });
      return Object.defineProperty(task, "promise", { value: promise });
    },
  };
});

vi.mock(import("~/components/files/office/worker-rpc"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createWorkerClient: ((worker: Worker) => {
      const client = actual.createWorkerClient(worker);
      const call = client.call.bind(client);
      return {
        ...client,
        call: async (...args: Parameters<typeof call>) => {
          if (args[0] === "layout" && hook.holdWordLayout) {
            await hook.wordLayoutGate;
          }
          const result = await call(...args);
          if (args[0] === "open" && hook.holdWordLayout && result && typeof result === "object") {
            return { ...result, loading: true };
          }
          return result;
        },
      };
    }) as typeof actual.createWorkerClient,
  };
});

vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (original) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    original<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

function forcePdfJsViewer() {
  const descriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, "pdfViewerEnabled");
  Object.defineProperty(navigator, "pdfViewerEnabled", { configurable: true, get: () => false });
  return {
    [Symbol.dispose]: () => {
      if (descriptor) Object.defineProperty(Navigator.prototype, "pdfViewerEnabled", descriptor);
      else Reflect.deleteProperty(navigator, "pdfViewerEnabled");
    },
  };
}

function docServer(files: Record<string, ArrayBuffer>) {
  const held = new Map(Object.entries(files));
  const list = answerRpc(WS_METHODS.projectsListEntries, () =>
    Effect.succeed({
      entries: [...held.keys()].map((path) => ({ path, kind: "file" })),
      truncated: false,
    }),
  );
  const mint = answerRpc(
    WS_METHODS.assetsCreateUrl,
    (input: { resource: { path?: string; attachmentId?: string } }) => {
      const name = input.resource.attachmentId ?? input.resource.path!.split("/").at(-1)!;
      return Effect.succeed({
        relativeUrl: `/api/assets/token/${encodeURIComponent(name)}`,
        expiresAt: Date.now() + 3_600_000,
        fileRevision: "1",
      });
    },
  );
  const origFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    const name = /^\/api\/assets\/token\/(.+)$/.exec(url.pathname)?.[1];
    const buf = name && held.get(decodeURIComponent(name));
    if (buf) {
      const mime = decodeURIComponent(name).endsWith(".pdf")
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      return Promise.resolve(new Response(buf.slice(0), { headers: { "content-type": mime } }));
    }
    return origFetch(input, init);
  };
  return {
    [Symbol.dispose]: () => {
      globalThis.fetch = origFetch;
      list[Symbol.dispose]();
      mint[Symbol.dispose]();
    },
  };
}

function findTextNode(root: Element, needle: string): { node: Text; offset: number } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const at = text.data.indexOf(needle);
    if (at !== -1) return { node: text, offset: at };
  }
  throw new Error(`Text not found: ${needle}`);
}

function selectRangeWithPointer(
  target: Element,
  startNode: Node,
  startOffset: number,
  endNode: Node,
  endOffset: number,
) {
  target.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
  window.getSelection()!.setBaseAndExtent(startNode, startOffset, endNode, endOffset);
  document.dispatchEvent(new Event("selectionchange"));
  window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 1, bubbles: true }));
}

async function waitForReadyLayer(
  pageIndex: number,
  expectedText?: string,
  scope: ParentNode = document,
): Promise<HTMLElement> {
  const selector = `[data-document-page="${pageIndex}"] [data-document-text-layer][data-document-text-ready="true"]`;
  let matched: HTMLElement | null = null;
  await vi.waitFor(() => {
    const el = scope.querySelector<HTMLElement>(selector);
    expect(el).not.toBeNull();
    if (expectedText !== undefined) expect(el!.textContent ?? "").toContain(expectedText);
    matched = el;
  }, WAIT);
  return matched!;
}

const composer = page.getByTestId("composer-editor");
const toolbar = page.getByRole("toolbar", { name: "Selection actions" });
type Ref = ReturnType<typeof scopeThreadRef>;
const store = () => useComposerDraftStore.getState();
const quotes = (ref: Ref) => store().getComposerDraft(ref)?.reviewComments ?? [];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const addButton = () => toolbar.getByRole("button", { name: "Add to message" });
const messagesSent = () => dispatchedCommands().filter((c) => c.type === "message.dispatch");

async function openThreads(threads: ReturnType<typeof threadWithHistory>[], height = 800, acceptCommands = false) {
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  localStorage.setItem("t3code:preview-panel-width", "680");
  await page.viewport(1400, height);
  const environment = installFakeEnvironment(threads, { acceptCommands });
  const refs = threads.map((t) => scopeThreadRef(ENVIRONMENT_ID, t.id));
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${threads[0]!.id}`] }),
  );
  await router.load();
  return { environment, refs, router };
}

async function dragSixPages() {
  const p1 = await waitForReadyLayer(0, "PAGE-1-START");
  const scroller = document.querySelector<HTMLElement>('[aria-label="six.pdf"]')!;
  const start = findTextNode(p1, "PAGE-1-START");
  scroller.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
  window.getSelection()!.setBaseAndExtent(start.node, start.offset, start.node, start.offset + 12);
  document.dispatchEvent(new Event("selectionchange"));
  scroller.scrollTop = scroller.scrollHeight;
  scroller.dispatchEvent(new Event("scroll"));
  await vi.waitFor(() => expect(document.querySelector('[data-document-page="0"]')).toBeNull(), WAIT);
  const p6 = await waitForReadyLayer(5, "PAGE-6-END");
  const end = findTextNode(p6, "PAGE-6-END");
  const selection = window.getSelection()!;
  selection.setBaseAndExtent(selection.anchorNode ?? end.node, selection.anchorOffset, end.node, end.offset + 10);
  window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 1, bubbles: true }));
  await see(toolbar).toBeVisible();
}

function holdPage(number: number) {
  let open!: () => void;
  hook.gate = new Promise<void>((resolve) => (open = resolve));
  hook.gatePage = number;
  return () => {
    hook.gatePage = 0;
    open();
  };
}

it("does not say a passage was added while the message being written is an answer", { timeout: 45_000 }, async () => {
  using _pdf = forcePdfJsViewer();
  const base = threadWithHistory("answering", 1);
  const time = base.runs[0]!.requestedAt;
  const requestId = RuntimeRequestId.make("awaiting");
  const nodeId = NodeId.make("node-awaiting");
  const thread = {
    ...base,
    runtimeRequests: [
      { id: requestId, nodeId, providerTurnId: null, nativeRequestRef: null, kind: "user_input" as const, status: "pending" as const, responseCapability: { type: "message" as const }, createdAt: time, resolvedAt: null },
    ],
    items: [
      ...base.items,
      {
        id: TurnItemId.make("q"), threadId: base.id, runId: null, nodeId, providerThreadId: null, providerTurnId: null, nativeItemRef: null, parentItemId: null, ordinal: 3, status: "completed" as const, title: null, startedAt: time, completedAt: time, updatedAt: time, type: "user_input_request" as const, requestId,
        questions: [{ id: "basis", header: "Basis", question: "Which revision?", options: [{ label: "A", description: "Rev A" }], multiSelect: false }],
      },
    ],
  };
  const app = await openThreads([thread as never], 800, true);
  const ref = app.refs[0]!;
  using _env = app.environment;
  using _files = docServer({ "two.pdf": makeMultiPagePdf(2, 4) });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  await see(page.getByText("Which revision?")).toBeVisible();
  useRightPanelStore.getState().openFile(ref, "two.pdf");
  const layer = await waitForReadyLayer(0, "PAGE-1-START");
  await userEvent.click(composer);
  await userEvent.keyboard("My answer");
  const start = findTextNode(layer, "PAGE-1-START");
  selectRangeWithPointer(layer, start.node, start.offset, start.node, start.offset + 12);
  await pause(300);
  if (toolbar.query()) await userEvent.click(addButton());
  await pause(300);
  expect(composer.element().textContent).toBe("My answer");
  expect.soft(toolbar.getByRole("button", { name: "Added to message" }).query()).toBeNull();
  expect(quotes(ref)).toHaveLength(0);
});

it("does not put a passage in the next message when its own was sent during the read", { timeout: 45_000 }, async () => {
  using _pdf = forcePdfJsViewer();
  hook.failPage = 0;
  hook.gatePage = 0;
  const app = await openThreads([threadWithHistory("sent-mid-read", 1)], 340, true);
  const ref = app.refs[0]!;
  using _env = app.environment;
  using _files = docServer({ "six.pdf": makeMultiPagePdf(6, 10) });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  store().setPrompt(ref, "What governs here?");
  useRightPanelStore.getState().openFile(ref, "six.pdf");
  await dragSixPages();
  const release = holdPage(3);
  await userEvent.click(addButton());
  await pause(100);
  await userEvent.click(composer);
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() => expect(messagesSent()).toHaveLength(1), WAIT);
  release();
  await pause(800);
  expect(quotes(ref)).toHaveLength(0);
});

it("does not say nothing was added under a passage it did add", { timeout: 45_000 }, async () => {
  using _pdf = forcePdfJsViewer();
  hook.failPage = 0;
  hook.gatePage = 0;
  const app = await openThreads([threadWithHistory("second-add", 1)], 340);
  const ref = app.refs[0]!;
  using _env = app.environment;
  using _files = docServer({ "six.pdf": makeMultiPagePdf(6, 10) });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  useRightPanelStore.getState().openFile(ref, "six.pdf");
  await dragSixPages();
  const release = holdPage(3);
  await userEvent.click(addButton());
  await pause(100);
  const p6 = await waitForReadyLayer(5, "PAGE-6-END");
  const end = findTextNode(p6, "PAGE-6-END");
  end.node.parentElement!.scrollIntoView({ block: "center" });
  await pause(300);
  selectRangeWithPointer(p6, end.node, end.offset, end.node, end.offset + 10);
  await see(addButton()).toBeVisible();
  await userEvent.click(addButton());
  await vi.waitFor(() => expect(quotes(ref)).toHaveLength(1), WAIT);
  release();
  await pause(500);
  expect(toolbar.getByRole("alert").query()?.textContent ?? "").not.toContain("Nothing was added");
});

it("refuses a passage that takes the message past T3's 200 context records", { timeout: 45_000 }, async () => {
  const app = await openThreads([threadWithHistory("records", 1)], 800);
  const ref = app.refs[0]!;
  using _env = app.environment;
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  const add = (n: number) =>
    addDocumentQuote({ target: ref, filePath: "a.pdf", attached: false, rangeLabel: "p. 1", text: `Clause ${n}` });
  for (let n = 1; n <= 200; n += 1) expect(add(n).ok).toBe(true);
  const context = () =>
    buildMessageContext({ terminalContexts: [], reviewComments: quotes(ref), previewAnnotations: [], threadContexts: [], environmentContexts: [], replyTo: null, attachments: [] });
  const accepted = Schema.decodeUnknownExit(OrchestrationMessageContext);
  expect(accepted(context())._tag).toBe("Success");
  expect(add(201)).toEqual({ ok: false, reason: "too-many-contexts" });
  expect(accepted(context())._tag).toBe("Success");
});

it("refuses while a pending approval or queued message edit owns the composer, or on send/storage conflicts", { timeout: 60_000 }, async () => {
  using _pdf = forcePdfJsViewer();
  const approvalBase = threadWithHistory("approval", 1);
  const time = approvalBase.runs[0]!.requestedAt;
  const approvalReq = RuntimeRequestId.make("req-approval");
  const approvalNode = NodeId.make("node-approval");
  const approvalThread = {
    ...approvalBase,
    runtimeRequests: [
      { id: approvalReq, nodeId: approvalNode, providerTurnId: null, nativeRequestRef: null, kind: "command" as const, status: "pending" as const, responseCapability: { type: "message" as const }, createdAt: time, resolvedAt: null },
    ],
    items: [
      ...approvalBase.items,
      { id: TurnItemId.make("a"), threadId: approvalBase.id, runId: null, nodeId: approvalNode, providerThreadId: null, providerTurnId: null, nativeItemRef: null, parentItemId: null, ordinal: 3, status: "completed" as const, title: null, startedAt: time, completedAt: time, updatedAt: time, type: "approval_request" as const, requestId: approvalReq, requestKind: "command" as const, prompt: "Run check?" },
    ],
  };
  const queuedBase = threadWithHistory("queued-edit", 1);
  const firstItem = queuedBase.items[0]!;
  if (firstItem.type !== "user_message") throw new Error("Expected user message");
  const queuedThread = {
    ...queuedBase,
    items: [{ ...firstItem, inputIntent: "queued_turn" as const }],
    runs: [{ ...queuedBase.runs[0]!, status: "queued" as const, startedAt: null, completedAt: null }],
  };
  const plainThread = threadWithHistory("conflict", 1);
  const app = await openThreads([approvalThread as never, queuedThread as never, plainThread], 800);
  const [approvalRef, queuedRef, plainRef] = app.refs as [Ref, Ref, Ref];
  using _env = app.environment;
  using _files = docServer({ "p.pdf": makePdf([{ lines: ["Clause 1.2"] }]) });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();

  // 1. Pending approval refuses plainly.
  useRightPanelStore.getState().openFile(approvalRef, "p.pdf");
  const aLayer = await waitForReadyLayer(0, "Clause 1.2");
  const aNode = findTextNode(aLayer, "Clause 1.2");
  selectRangeWithPointer(aLayer, aNode.node, aNode.offset, aNode.node, aNode.offset + 10);
  await see(toolbar).toBeVisible();
  await userEvent.click(addButton());
  await see(toolbar.getByRole("alert")).toHaveTextContent("Could not add this passage to the message right now.");
  expect(quotes(approvalRef)).toHaveLength(0);

  // 2. Queued edit refuses plainly and leaves both queued edit and ordinary draft intact.
  await app.router.navigate({ to: "/$environmentId/$threadId", params: { environmentId: queuedRef.environmentId, threadId: queuedRef.threadId } });
  await userEvent.click(page.getByRole("button", { name: "Edit queued message" }));
  await see(composer).toHaveTextContent("Queued message");
  const queuedId = queuedRunEditDraftId(queuedRef, queuedThread.runs[0]!.id);
  const queuedBefore = readComposerDraftPrompt(queuedId);
  useRightPanelStore.getState().openFile(queuedRef, "p.pdf");
  const qLayer = await waitForReadyLayer(0, "Clause 1.2");
  const qNode = findTextNode(qLayer, "Clause 1.2");
  selectRangeWithPointer(qLayer, qNode.node, qNode.offset, qNode.node, qNode.offset + 10);
  await see(toolbar).toBeVisible();
  await userEvent.click(addButton());
  await see(toolbar.getByRole("alert")).toHaveTextContent("Could not add this passage to the message right now.");
  expect(quotes(queuedRef)).toHaveLength(0);
  expect(readComposerDraftPrompt(queuedId)).toBe(queuedBefore);

  // 3. Another window's storage edit refuses plainly and keeps draft intact.
  await app.router.navigate({ to: "/$environmentId/$threadId", params: { environmentId: plainRef.environmentId, threadId: plainRef.threadId } });
  useRightPanelStore.getState().openFile(plainRef, "p.pdf");
  await waitForReadyLayer(0, "Clause 1.2");
  const key = composerTargetKey(plainRef);
  const previous = localStorage.getItem(COMPOSER_DRAFT_STORAGE_KEY);
  const saved = previous ? JSON.parse(previous) : { version: useComposerDraftStore.persist.getOptions().version, state: { draftsByThreadKey: {}, draftThreadsByThreadKey: {} } };
  saved.state.draftsByThreadKey[key] = { prompt: "Other window", attachments: [] };
  localStorage.setItem(COMPOSER_DRAFT_STORAGE_KEY, JSON.stringify(saved));
  expect(addDocumentQuote({ target: plainRef, filePath: "p.pdf", attached: false, rangeLabel: "p. 1", text: "Clause 1.2" })).toEqual({ ok: false, reason: "unavailable" });
  expect(quotes(plainRef)).toHaveLength(0);
  if (previous === null) localStorage.removeItem(COMPOSER_DRAFT_STORAGE_KEY);
  else localStorage.setItem(COMPOSER_DRAFT_STORAGE_KEY, previous);

  // 4. Message currently sending refuses plainly without changing draft.
  store().setPrompt(plainRef, "Sending message");
  const sendingBefore = store().sendingDraftsByThreadKey;
  const plainDraft = store().getComposerDraft(plainRef)!;
  expect(plainDraft).toBeDefined();
  useComposerDraftStore.setState({ sendingDraftsByThreadKey: { ...sendingBefore, [key]: plainDraft } });
  expect(addDocumentQuote({ target: plainRef, filePath: "p.pdf", attached: false, rangeLabel: "p. 1", text: "Clause 1.2" })).toEqual({ ok: false, reason: "unavailable" });
  expect(quotes(plainRef)).toHaveLength(0);
  useComposerDraftStore.setState({ sendingDraftsByThreadKey: sendingBefore });
  store().setPrompt(plainRef, "");

  // 5. File path > 2,048 characters refuses with path-too-long message.
  const longPath = `${"a".repeat(2_050)}.pdf`;
  expect(addDocumentQuote({ target: plainRef, filePath: longPath, attached: false, rangeLabel: "p. 1", text: "Clause 1.2" })).toEqual({ ok: false, reason: "path-too-long" });
});

it("does not report loading after scrolling away from a Word selection's end page", { timeout: 45_000 }, async () => {
  const app = await openThreads([threadWithHistory("word-scroll-end", 1)], 340);
  const ref = app.refs[0]!;
  using _env = app.environment;
  using _files = docServer({ "six.docx": makeMultiPageDocx(6) });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  useRightPanelStore.getState().openFile(ref, "six.docx");
  const w6 = await (async () => {
    const first = await waitForReadyLayer(0, "WPAGE-1-START");
    const scroller = first.closest<HTMLElement>("[data-office-pages]")!;
    scroller.scrollTop = scroller.scrollHeight;
    scroller.dispatchEvent(new Event("scroll"));
    return waitForReadyLayer(5, "WPAGE-6-END");
  })();
  const scroller = w6.closest<HTMLElement>("[data-office-pages]")!;
  const end = findTextNode(w6, "WPAGE-6-END");
  end.node.parentElement!.scrollIntoView({ block: "center" });
  await pause(150);
  selectRangeWithPointer(w6, end.node, end.offset, end.node, end.offset + 11);
  await see(toolbar).toBeVisible();
  // Scroll back to top so page 6 unmounts its text layer.
  scroller.scrollTop = 0;
  scroller.dispatchEvent(new Event("scroll"));
  await vi.waitFor(() => {
    expect(document.querySelector('[data-document-page="5"] [data-document-text-layer]')).toBeNull();
  }, WAIT);
  const placeholder = document.querySelector<HTMLElement>('[data-document-page="5"]')!;
  expect(resolveDocumentBoundary(scroller, placeholder, 0, 6, "end")).toEqual({ status: "uncertain" });
  // If the toolbar re-surfaces after scroll, clicking Add must not falsely report "still loading".
  if (toolbar.query()) {
    await userEvent.click(addButton());
    await pause(300);
    expect(toolbar.getByRole("alert").query()?.textContent ?? "").not.toContain("still loading");
  }
});

it("refuses select-all while a Word document is still laying out, and succeeds once ready", { timeout: 45_000 }, async () => {
  let openLayout!: () => void;
  hook.holdWordLayout = true;
  hook.wordLayoutGate = new Promise<void>((resolve) => (openLayout = resolve));
  const app = await openThreads([threadWithHistory("word-loading", 1)], 800);
  const ref = app.refs[0]!;
  using _env = app.environment;
  using _files = docServer({ "long.docx": makeMultiPageDocx(6) });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  useRightPanelStore.getState().openFile(ref, "long.docx");
  const layer = await waitForReadyLayer(0, "WPAGE-1-START");
  const scroller = layer.closest<HTMLElement>("[data-office-pages]")!;
  try {
    scroller.focus();
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
    await see(toolbar).toBeVisible();
    await userEvent.click(addButton());
    await see(toolbar.getByRole("alert")).toHaveTextContent(
      "The document is still loading. Try again once all pages are ready.",
    );
    expect(quotes(ref)).toHaveLength(0);
  } finally {
    hook.holdWordLayout = false;
    openLayout();
  }
  await pause(400);
  await userEvent.click(addButton());
  await vi.waitFor(() => expect(quotes(ref)).toHaveLength(1), WAIT);
  expect(quotes(ref)[0]!.rangeLabel).toBe("pp. 1–6");
});

it("tells the person a passage was refused when they have gone on to their message", { timeout: 40_000 }, async () => {
  using _pdf = forcePdfJsViewer();
  hook.failPage = 0;
  hook.gatePage = 0;
  const app = await openThreads([threadWithHistory("gone-on", 1)], 800);
  const ref = app.refs[0]!;
  using _env = app.environment;
  const words = "The contractor shall verify each pressure boundary weld against the acceptance table before release.";
  using _files = docServer({
    "standard.pdf": makePdf(
      Array.from({ length: 10 }, (_, i) => ({
        height: 792,
        lines: [`PAGE-${i + 1}-START`, ...Array.from({ length: 40 }, (_, j) => `${i + 1}.${j + 1} ${words}`)],
      })),
    ),
  });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  useRightPanelStore.getState().openFile(ref, "standard.pdf");
  const layer = await waitForReadyLayer(0, "PAGE-1-START");
  layer.closest<HTMLElement>('[role="region"]')!.focus();
  await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
  await see(toolbar).toBeVisible();
  // Hold page 10 (outside the overscan window) so the read stays in flight while leaving the viewer.
  expect(document.querySelector('[data-document-page="9"]')).toBeNull();
  const release = holdPage(10);
  try {
    await userEvent.click(addButton());
    await userEvent.click(composer);
    await expect.element(toolbar, WAIT).not.toBeInTheDocument();
    await userEvent.keyboard("What governs here?");
  } finally {
    release();
  }
  await see(page.getByText(/too long to add to a message/)).toBeVisible();
  expect(quotes(ref)).toHaveLength(0);
  expect(composer.element().textContent).toContain("What governs here?");
});
