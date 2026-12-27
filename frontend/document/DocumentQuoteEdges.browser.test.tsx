import { scopeThreadRef } from "@t3tools/client-runtime/environment";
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
import { useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  answerRpc,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { makeMultiPageDocx, makeMultiPagePdf, makePdf } from "./testDocs";

const WAIT = { timeout: 15_000 };
const see = (target: Parameters<typeof expect.element>[0]) => expect.element(target, WAIT);

// Optional fault/gate hook for simulating slow or failing engine page reads.
const pdfHook = vi.hoisted(() => ({
  failPage: 0,
  gatePage: 0,
  gate: Promise.resolve(),
  open: () => {},
}));

vi.mock(import("pdfjs-dist/build/pdf.worker.min.mjs?url"), async () => {
  const { default: source } = await import("pdfjs-dist/build/pdf.worker.min.mjs?raw");
  return {
    default: URL.createObjectURL(new Blob([source], { type: "text/javascript" })),
  };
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
            if (num === pdfHook.gatePage) await pdfHook.gate;
            if (num === pdfHook.failPage) throw new Error("Simulated PDF read failure");
            return orig(params);
          };
          p.streamTextContent = (params?: Parameters<typeof origStream>[0]) => {
            if (num !== pdfHook.gatePage) return origStream(params);
            const gate = pdfHook.gate;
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
  Object.defineProperty(navigator, "pdfViewerEnabled", {
    configurable: true,
    get: () => false,
  });
  return {
    [Symbol.dispose]: () => {
      if (descriptor) Object.defineProperty(Navigator.prototype, "pdfViewerEnabled", descriptor);
      else Reflect.deleteProperty(navigator, "pdfViewerEnabled");
    },
  };
}

function docServer(files: Record<string, ArrayBuffer>) {
  const held = new Map(Object.entries(files));
  const revs = new Map([...held.keys()].map((k) => [k, 1]));
  const list = answerRpc(WS_METHODS.projectsListEntries, () =>
    Effect.succeed({
      entries: [...held.keys()].map((path) => ({ path, kind: "file" })),
      truncated: false,
    }),
  );
  const mint = answerRpc(WS_METHODS.assetsCreateUrl, (input: { resource: { path: string } }) => {
    const name = input.resource.path.split("/").at(-1)!;
    return Effect.succeed({
      relativeUrl: `/api/assets/token/${encodeURIComponent(name)}`,
      expiresAt: Date.now() + 3_600_000,
      fileRevision: String(revs.get(name) ?? 0),
    });
  });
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
    save: (name: string, buf: ArrayBuffer) => {
      held.set(name, buf);
      revs.set(name, (revs.get(name) ?? 0) + 1);
    },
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
    if (expectedText !== undefined) {
      expect(el!.textContent ?? "").toContain(expectedText);
    }
    matched = el;
  }, WAIT);
  return matched!;
}

const composer = page.getByTestId("composer-editor");
const toolbar = page.getByRole("toolbar", { name: "Selection actions" });

async function openApp(ids: string[], height = 800) {
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  localStorage.setItem("t3code:preview-panel-width", "680");
  await page.viewport(1400, height);
  const threads = ids.map((id) => threadWithHistory(id, 1));
  const environment = installFakeEnvironment(threads);
  const refs = threads.map((t) => scopeThreadRef(ENVIRONMENT_ID, t.id));
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${threads[0]!.id}`] }),
  );
  await router.load();
  return { environment, refs, router };
}

it(
  "gathers unmounted start and intermediate pages on virtualized forward and backward drags and refuses uncertain starts",
  { timeout: 90_000 },
  async () => {
    using _pdf = forcePdfJsViewer();
    pdfHook.failPage = 0;
    pdfHook.gatePage = 0;
    // Short viewport forces PdfViewer and OfficePages to unmount distant pages.
    const app = await openApp(["virt"], 340);
    const ref = app.refs[0]!;
    using _env = app.environment;
    using _files = docServer({
      "six.pdf": makeMultiPagePdf(6, 10),
      "six.docx": makeMultiPageDocx(6),
    });
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    const comments = () => useComposerDraftStore.getState().getComposerDraft(ref)?.reviewComments ?? [];

    // 1. Forward PDF drag starting on page 1, scrolling until page 1 unmounts, ending on page 6.
    useRightPanelStore.getState().openFile(ref, "six.pdf");
    const p1 = await waitForReadyLayer(0, "PAGE-1-START");
    const scroller = document.querySelector<HTMLElement>('[aria-label="six.pdf"]')!;
    const s1 = findTextNode(p1, "PAGE-1-START");
    scroller.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
    window.getSelection()!.setBaseAndExtent(s1.node, s1.offset, s1.node, s1.offset + 12);
    document.dispatchEvent(new Event("selectionchange"));
    // Scroll to bottom so page 1 leaves PdfViewer's overscan window.
    scroller.scrollTop = scroller.scrollHeight;
    scroller.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => {
      expect(document.querySelector('[data-document-page="0"]')).toBeNull();
    }, WAIT);
    const p6 = await waitForReadyLayer(5, "PAGE-6-END");
    const e6 = findTextNode(p6, "PAGE-6-END");
    window.getSelection()!.setBaseAndExtent(
      window.getSelection()!.anchorNode ?? e6.node,
      window.getSelection()!.anchorOffset,
      e6.node,
      e6.offset + 10,
    );
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 1, bubbles: true }));
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(comments()).toHaveLength(1), WAIT);
    expect(comments()[0]!.rangeLabel).toBe("pp. 1–6");
    for (let n = 1; n <= 6; n += 1) {
      expect(comments()[0]!.diff).toContain(`PAGE-${n}-START`);
    }
    expect(comments()[0]!.diff).toContain("PAGE-6-END");

    // 2. Backward PDF drag starting on page 6 and scrolling up until page 6 unmounts.
    const p6b = await waitForReadyLayer(5);
    const s6 = findTextNode(p6b, "PAGE-6-END");
    scroller.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
    window.getSelection()!.setBaseAndExtent(s6.node, s6.offset + 10, s6.node, s6.offset);
    document.dispatchEvent(new Event("selectionchange"));
    scroller.scrollTop = 0;
    scroller.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => {
      expect(document.querySelector('[data-document-page="5"]')).toBeNull();
    }, WAIT);
    const p1b = await waitForReadyLayer(0);
    const e1 = findTextNode(p1b, "PAGE-1-START");
    window.getSelection()!.setBaseAndExtent(
      window.getSelection()!.anchorNode ?? e1.node,
      window.getSelection()!.anchorOffset,
      e1.node,
      e1.offset,
    );
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 1, bubbles: true }));
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(comments()).toHaveLength(2), WAIT);
    expect(comments()[1]!.rangeLabel).toBe("pp. 1–6");
    expect(comments()[1]!.diff).toContain("PAGE-1-START");
    expect(comments()[1]!.diff).toContain("PAGE-6-END");

    // 3. Uncertain start (page 0 unmounted, no prior drag anchor recorded) refuses plainly.
    scroller.scrollTop = scroller.scrollHeight;
    scroller.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => {
      expect(document.querySelector('[data-document-page="0"]')).toBeNull();
    }, WAIT);
    const p6c = await waitForReadyLayer(5, "PAGE-6-END");
    const end6 = findTextNode(p6c, "PAGE-6-END");
    // Center PAGE-6-END inside the short viewport while page 0 stays unmounted.
    end6.node.parentElement!.scrollIntoView({ block: "center" });
    scroller.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => {
      expect(document.querySelector('[data-document-page="0"]')).toBeNull();
    }, WAIT);
    // Reset any recorded anchor with a fresh pointerdown outside text, then place selection on wrapper.
    scroller.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 1, bubbles: true }));
    window.getSelection()!.setBaseAndExtent(scroller.firstElementChild!, 0, end6.node, end6.offset + 10);
    document.dispatchEvent(new Event("selectionchange"));
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await see(toolbar.getByRole("alert")).toHaveTextContent(
      "Could not determine where this selection starts and ends. Select the passage again.",
    );
    expect(comments()).toHaveLength(2);

    // 4. Virtualized forward Word drag starting on page 1, scrolling until page 1 text layer unmounts.
    useRightPanelStore.getState().openFile(ref, "six.docx");
    const w1 = await waitForReadyLayer(0, "WPAGE-1-START");
    const wScroller = document.querySelector<HTMLElement>("[data-office-pages]")!;
    const ws1 = findTextNode(w1, "WPAGE-1-START");
    wScroller.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
    window.getSelection()!.setBaseAndExtent(ws1.node, ws1.offset, ws1.node, ws1.offset + 13);
    document.dispatchEvent(new Event("selectionchange"));
    wScroller.scrollTop = wScroller.scrollHeight;
    wScroller.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => {
      expect(document.querySelector('[data-document-page="0"] [data-document-text-layer]')).toBeNull();
    }, WAIT);
    const w6 = await waitForReadyLayer(5);
    const we6 = findTextNode(w6, "WPAGE-6-END");
    window.getSelection()!.setBaseAndExtent(
      window.getSelection()!.anchorNode ?? we6.node,
      window.getSelection()!.anchorOffset,
      we6.node,
      we6.offset + 11,
    );
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 1, bubbles: true }));
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(comments()).toHaveLength(3), WAIT);
    expect(comments()[2]!.rangeLabel).toBe("pp. 1–6");
    for (let n = 1; n <= 6; n += 1) {
      expect(comments()[2]!.diff).toContain(`WPAGE-${n}-START`);
    }
    expect(comments()[2]!.diff).toContain("WPAGE-6-END");
  },
);

it(
  "refuses oversize passages, oversize messages, unclosed code blocks and unreadable pages plainly",
  { timeout: 90_000 },
  async () => {
    using _pdf = forcePdfJsViewer();
    pdfHook.failPage = 0;
    pdfHook.gatePage = 0;
    // 1. >32,000-character selection across 12 normal pages refused plainly.
    const hugePages = Array.from({ length: 12 }, (_, p) => ({
      height: 792,
      lines: Array.from({ length: 42 }, (_, i) => `P${p}R${i} ` + "abcdefghij".repeat(6)),
    }));
    const app = await openApp(["limits"], 800);
    const ref = app.refs[0]!;
    using _env = app.environment;
    using files = docServer({
      "huge.pdf": makePdf(hugePages),
      "two.pdf": makeMultiPagePdf(2, 4),
      "six-fail.pdf": makeMultiPagePdf(6, 10),
    });
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    const draft = () => useComposerDraftStore.getState().getComposerDraft(ref);

    // 1. >32,000-character selection refused plainly.
    useRightPanelStore.getState().openFile(ref, "huge.pdf");
    await waitForReadyLayer(0, "P0R0");
    await userEvent.click(page.getByRole("region", { name: "huge.pdf" }));
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await see(toolbar.getByRole("alert")).toHaveTextContent(
      "This passage is too long to add to a message. Select less text.",
    );
    expect(draft()?.reviewComments ?? []).toHaveLength(0);

    // 2. Unclosed code block refuses plainly.
    const hugeRegion = page.getByRole("region", { name: "huge.pdf" });
    useRightPanelStore.getState().openFile(ref, "two.pdf");
    await expect.element(hugeRegion).not.toBeInTheDocument();
    const p1 = await waitForReadyLayer(0, "PAGE-1-START");
    useComposerDraftStore.getState().setPrompt(ref, "Look at:\n```ts\nconst x = 1");
    const s = findTextNode(p1, "PAGE-1-START");
    const e = findTextNode(p1, "PAGE-1-END");
    selectRangeWithPointer(p1, s.node, s.offset, e.node, e.offset + 10);
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await see(toolbar.getByRole("alert")).toHaveTextContent(
      "Close the code block in the message before adding a passage.",
    );
    expect(draft()?.reviewComments ?? []).toHaveLength(0);
    expect(draft()?.prompt).toBe("Look at:\n```ts\nconst x = 1");

    // 3. Expanded message over 120,000 characters refuses plainly.
    useComposerDraftStore.getState().setPrompt(ref, "x".repeat(119_800));
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await see(toolbar.getByRole("alert")).toHaveTextContent(
      "This passage does not fit in the message. Nothing was added.",
    );
    expect(draft()?.reviewComments ?? []).toHaveLength(0);

    // 4. Engine read failure on unmounted intermediate page refuses plainly without adding shortened quote.
    await page.viewport(1400, 340);
    useComposerDraftStore.getState().setPrompt(ref, "");
    const twoRegion = page.getByRole("region", { name: "two.pdf" });
    useRightPanelStore.getState().openFile(ref, "six-fail.pdf");
    await expect.element(twoRegion).not.toBeInTheDocument();
    const fp1 = await waitForReadyLayer(0, "PAGE-1-START");
    const fScroller = document.querySelector<HTMLElement>('[aria-label="six-fail.pdf"]')!;
    pdfHook.failPage = 3;
    const fs1 = findTextNode(fp1, "PAGE-1-START");
    fScroller.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
    window.getSelection()!.setBaseAndExtent(fs1.node, fs1.offset, fs1.node, fs1.offset + 12);
    document.dispatchEvent(new Event("selectionchange"));
    fScroller.scrollTop = fScroller.scrollHeight;
    fScroller.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => {
      expect(document.querySelector('[data-document-page="0"]')).toBeNull();
    }, WAIT);
    const fp6 = await waitForReadyLayer(5, "PAGE-6-END");
    const fe6 = findTextNode(fp6, "PAGE-6-END");
    window.getSelection()!.setBaseAndExtent(
      window.getSelection()!.anchorNode ?? fe6.node,
      window.getSelection()!.anchorOffset,
      fe6.node,
      fe6.offset + 10,
    );
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 1, bubbles: true }));
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await see(toolbar.getByRole("alert")).toHaveTextContent(
      "Part of this passage could not be read. Nothing was added.",
    );
    expect(draft()?.reviewComments ?? []).toHaveLength(0);
    pdfHook.failPage = 0;

    // 5. Aborting a mid-flight page read when the file is replaced and refreshed leaks nothing.
    let openGate!: () => void;
    pdfHook.gate = new Promise<void>((resolve) => {
      openGate = resolve;
    });
    pdfHook.gatePage = 3;
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    files.save("six-fail.pdf", makeMultiPagePdf(6, 4));
    await userEvent.click(page.getByRole("button", { name: "Refresh workspace files" }));
    await expect.element(toolbar).not.toBeInTheDocument();
    openGate();
    pdfHook.gatePage = 0;
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(draft()?.reviewComments ?? []).toHaveLength(0);

    // 6. Selecting across a page whose text layer has not arrived yet refuses plainly.
    await page.viewport(1400, 800);
    let openPending!: () => void;
    pdfHook.gate = new Promise<void>((resolve) => {
      openPending = resolve;
    });
    pdfHook.gatePage = 2;
    const sixFailRegion = page.getByRole("region", { name: "six-fail.pdf" });
    useRightPanelStore.getState().openFile(ref, "two.pdf");
    await expect.element(sixFailRegion).not.toBeInTheDocument();
    const ready1 = await waitForReadyLayer(0, "PAGE-1-START");
    await vi.waitFor(() => {
      expect(
        document.querySelector('[data-document-page="1"] [data-document-text-layer][data-document-text-ready="false"]'),
      ).not.toBeNull();
    }, WAIT);
    const pendingPage = document.querySelector<HTMLElement>('[data-document-page="1"]')!;
    const start1 = findTextNode(ready1, "PAGE-1-START");
    selectRangeWithPointer(ready1, start1.node, start1.offset, pendingPage, 0);
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await see(toolbar.getByRole("alert")).toHaveTextContent(
      "This page is still loading. Try again once its text appears.",
    );
    expect(draft()?.reviewComments ?? []).toHaveLength(0);
    openPending();
    pdfHook.gatePage = 0;
  },
);

it(
  "dismisses toolbar on zoom, reload, switch, close, aborts mid-flight reads and isolates two threads",
  { timeout: 90_000 },
  async () => {
    using _pdf = forcePdfJsViewer();
    pdfHook.failPage = 0;
    pdfHook.gatePage = 0;
    const app = await openApp(["thread-a", "thread-b"], 800);
    const [refA, refB] = app.refs as [ReturnType<typeof scopeThreadRef>, ReturnType<typeof scopeThreadRef>];
    using _env = app.environment;
    using _files = docServer({
      "a.pdf": makeMultiPagePdf(3, 6),
      "b.pdf": makePdf([{ lines: ["FILE-B-CONTENT Clause B.1"] }]),
    });
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    const commentsA = () => useComposerDraftStore.getState().getComposerDraft(refA)?.reviewComments ?? [];
    const commentsB = () => useComposerDraftStore.getState().getComposerDraft(refB)?.reviewComments ?? [];

    useRightPanelStore.getState().openFile(refA, "a.pdf");
    const layerA = await waitForReadyLayer(0, "PAGE-1-START");
    const sA = findTextNode(layerA, "PAGE-1-START");
    const eA = findTextNode(layerA, "PAGE-1-END");
    selectRangeWithPointer(layerA, sA.node, sA.offset, eA.node, eA.offset + 10);
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(commentsA()).toHaveLength(1), WAIT);
    const originalA = commentsA()[0]!.diff;

    // 1. Zoom dismisses stale toolbar.
    selectRangeWithPointer(layerA, sA.node, sA.offset, eA.node, eA.offset + 10);
    await see(toolbar).toBeVisible();
    const widthBeforeZoom = layerA.clientWidth;
    await userEvent.click(page.getByRole("button", { name: "Zoom in" }));
    await expect.element(toolbar).not.toBeInTheDocument();
    expect(commentsA()[0]!.diff).toBe(originalA);

    // PdfViewer keeps the old text marked ready until its deferred repaint starts.
    await vi.waitFor(() => expect(sA.node.isConnected).toBe(false), WAIT);
    const layerA2 = await waitForReadyLayer(0, "PAGE-1-START");
    expect(layerA2.clientWidth).toBeGreaterThan(widthBeforeZoom);

    // 2. File switch dismisses toolbar and never mixes text or name.
    const sA2 = findTextNode(layerA2, "PAGE-1-START");
    selectRangeWithPointer(layerA2, sA2.node, sA2.offset, sA2.node, sA2.offset + 12);
    await see(toolbar).toBeVisible();
    useRightPanelStore.getState().openFile(refA, "b.pdf");
    await expect.element(toolbar).not.toBeInTheDocument();
    const layerB = await waitForReadyLayer(0, "FILE-B-CONTENT");
    const sB = findTextNode(layerB, "FILE-B-CONTENT");
    selectRangeWithPointer(layerB, sB.node, sB.offset, sB.node, sB.offset + 14);
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(commentsA()).toHaveLength(2), WAIT);
    expect(commentsA()[0]!.filePath).toBe("a.pdf");
    expect(commentsA()[0]!.diff).toBe(originalA);
    expect(commentsA()[1]!.filePath).toBe("b.pdf");
    expect(commentsA()[1]!.diff).toBe("FILE-B-CONTENT");

    // 3. Reloading a file clears toolbar while keeping existing quotes intact.
    selectRangeWithPointer(layerB, sB.node, sB.offset, sB.node, sB.offset + 14);
    await see(toolbar).toBeVisible();
    await userEvent.click(page.getByRole("button", { name: "Refresh workspace files" }));
    await expect.element(toolbar).not.toBeInTheDocument();
    expect(commentsA()).toHaveLength(2);

    // 4. Two threads with the same file open stay isolated.
    useRightPanelStore.getState().openFile(refB, "b.pdf");
    await app.router.navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: refB.environmentId, threadId: refB.threadId },
    });
    await see(composer).toBeVisible();
    const layerB2 = await waitForReadyLayer(0, "FILE-B-CONTENT");
    const sB2 = findTextNode(layerB2, "FILE-B-CONTENT");
    selectRangeWithPointer(layerB2, sB2.node, sB2.offset, sB2.node, sB2.offset + 14);
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(commentsB()).toHaveLength(1), WAIT);
    expect(commentsB()[0]!.filePath).toBe("b.pdf");
    expect(commentsA()).toHaveLength(2);

    // 5. Closing the right panel removes the toolbar immediately.
    selectRangeWithPointer(layerB2, sB2.node, sB2.offset, sB2.node, sB2.offset + 14);
    await see(toolbar).toBeVisible();
    useRightPanelStore.getState().close(refB);
    await expect.element(toolbar).not.toBeInTheDocument();
  },
);
