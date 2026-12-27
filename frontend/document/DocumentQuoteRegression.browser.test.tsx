import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { COMPOSER_CONTEXT_MAX_RECORDS, OrchestrationMessageContext } from "@t3tools/contracts/composerContext";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { createMemoryHistory } from "@tanstack/react-router";
import * as Effect from "effect/Effect";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import * as Schema from "effect/Schema";
import { buildMessageContext } from "~/lib/composerContextRecords";
import { buildDocumentReviewComment } from "./documentQuote";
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
import { makeDocx, makeMultiPageDocx, makeMultiPagePdf, makePdf } from "./testDocs";

const WAIT = { timeout: 15_000 };
const see = (target: Parameters<typeof expect.element>[0]) => expect.element(target, WAIT);

// Resolve the last page normally, then hold delivery until the original viewer unmounts.
const pageDelivery = vi.hoisted(() => ({
  delayed: 0,
  arrived: false,
  gate: Promise.resolve(),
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
          Object.defineProperty(p, "__docHooked", { value: true });
          p.getTextContent = async (params?: Parameters<typeof orig>[0]) => {
            const result = await orig(params);
            if (num === pageDelivery.delayed) {
              pageDelivery.arrived = true;
              await pageDelivery.gate;
            }
            return result;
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
  target.dispatchEvent(
    new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }),
  );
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

// Keep the real Word worker. Only defer delivery of the last text response to the viewer.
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
          const [method, input] = args;
          const result = await call(...args);
          if (
            method === "text" &&
            typeof input === "object" &&
            input &&
            "index" in input &&
            input.index === pageDelivery.delayed - 1
          ) {
            pageDelivery.arrived = true;
            await pageDelivery.gate;
          }
          return result;
        },
      };
    }) as typeof actual.createWorkerClient,
  };
});
const settle = (ms = 150) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const addPassage = () => userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));

// Use Playwright's real held mouse. setBaseAndExtent would supply the very endpoints in dispute.
for (const kind of ["pdf", "docx"] as const) {
  for (const gesture of ["return", "extend"] as const) {
    it(
      `checks the ${kind} selection after a long drag and ${gesture}`,
      { timeout: 30_000 },
      async () => {
        using _pdf = forcePdfJsViewer();
        const app = await openApp([gesture + kind], 500);
        const ref = app.refs[0]!;
        using _env = app.environment;
        const name = gesture + "." + kind;
        using _files = docServer({
          [name]: kind === "pdf" ? makeMultiPagePdf(6, 6) : makeMultiPageDocx(6),
        });
        await using _app = await render(<AppRoot router={app.router} />, { router: false });
        await see(composer).toBeVisible();
        useRightPanelStore.getState().openFile(ref, name);
        const start = await waitForReadyLayer(0, "PAGE-1-START");
        const scroller = start.closest<HTMLElement>('[role="region"], [data-office-pages]')!;
        await settle(350);
        const scrollToPage = async (index: number) => {
          scroller.scrollTop = (scroller.scrollHeight / 6) * index;
          await waitForReadyLayer(index, `PAGE-${index + 1}-START`);
          await settle(100);
          return waitForReadyLayer(index, `PAGE-${index + 1}-START`);
        };
        const move = (layer: Element, needle: string, x?: number) => {
          const span = findTextNode(layer, needle).node.parentElement!;
          const box = span.getBoundingClientRect();
          return userEvent.hover(span, {
            position: { x: x ?? box.width / 2, y: box.height / 2 },
            force: true,
          });
        };

        const body = kind === "pdf" ? "line 4" : "middle";
        await move(start, "PAGE-1-START", 21);
        await commands.pointerDown();
        let initial = "";
        try {
          await move(start, body);
          await settle();
          initial = window.getSelection()!.toString();
          expect(initial).toContain("requirement");
          for (let index = 1; index < 5; index++) {
            await move(await scrollToPage(index), body, index % 2 ? 36 : 47);
            await settle(40);
          }
          const last = await scrollToPage(5);
          expect(start.isConnected).toBe(false);
          if (gesture === "return") {
            await move(await scrollToPage(0), "PAGE-1-END", 55);
          } else {
            await move(last, "PAGE-6-START", 7);
          }
          await settle();
        } finally {
          await commands.pointerUp();
        }
        await see(toolbar).toBeVisible();
        if (gesture === "extend") {
          // Dismiss the floating action so the Shift-click lands on text.
          await userEvent.keyboard("{Escape}");
          const last = await waitForReadyLayer(5);
          const line = findTextNode(last, "PAGE-6-END").node.parentElement!;
          await userEvent.click(line, { modifiers: ["Shift"], position: { x: 38, y: 2 } });
          await see(toolbar).toBeVisible();
        }
        const highlighted = window.getSelection()!.toString();
        expect(highlighted.trim()).not.toBe("");
        await addPassage();
        const comments = () =>
          useComposerDraftStore.getState().getComposerDraft(ref)?.reviewComments ?? [];
        await vi.waitFor(() => {
          expect(comments().length || toolbar.getByRole("alert").query()?.textContent).toBeTruthy();
        }, WAIT);
        if (!comments().length) return; // An explicitly refused uncertain selection is safe.
        const quote = comments()[0]!;
        if (gesture === "return") {
          // The start page is mounted again. Its on-screen highlight must agree with the quote.
          expect(quote.diff.trim()).toBe(highlighted.trim());
        } else {
          expect(quote.rangeLabel).toBe("pp. 1–6");
          expect(quote.diff.startsWith(initial)).toBe(true);
          expect(quote.diff).toContain("PAGE-6-END");
        }
      },
    );
  }
}
for (const action of ["switch", "reload", "close", "word-reload"] as const) {
  it(`discards a completed page read delivered after ${action}`, { timeout: 30_000 }, async () => {
    using _pdf = forcePdfJsViewer();
    const app = await openApp(["late-" + action], 400);
    const ref = app.refs[0]!;
    using _env = app.environment;
    const word = action === "word-reload";
    const name = action + (word ? ".docx" : ".pdf");
    using files = docServer({
      [name]: word ? makeMultiPageDocx(6) : makeMultiPagePdf(6, 5),
      "other.pdf": makePdf([{ lines: ["REPLACEMENT"] }]),
    });
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    useRightPanelStore.getState().openFile(ref, name);
    const layer = await waitForReadyLayer(0, "PAGE-1-START");
    await settle(300);
    const draft = () => useComposerDraftStore.getState().getComposerDraft(ref);
    pageDelivery.arrived = false;
    pageDelivery.delayed = 6;
    let release!: () => void;
    pageDelivery.gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      layer.closest<HTMLElement>('[role="region"], [data-office-pages]')!.focus();
      await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
      await see(toolbar).toBeVisible();
      await addPassage();
      await vi.waitFor(() => expect(pageDelivery.arrived).toBe(true), WAIT);
      expect(draft()?.reviewComments ?? []).toHaveLength(0);
      if (action === "switch") {
        useRightPanelStore.getState().openFile(ref, "other.pdf");
        await waitForReadyLayer(0, "REPLACEMENT");
      } else if (action === "reload" || word) {
        files.save(
          name,
          word
            ? makeDocx([[{ kind: "p", runs: [{ text: "REPLACEMENT" }] }]])
            : makePdf([{ lines: ["REPLACEMENT"] }]),
        );
        await userEvent.click(page.getByRole("button", { name: "Refresh workspace files" }));
        await waitForReadyLayer(0, "REPLACEMENT");
      } else {
        useRightPanelStore.getState().close(ref);
      }
      await expect.element(toolbar).not.toBeInTheDocument();
      await vi.waitFor(() => expect(layer.isConnected).toBe(false), WAIT);
    } finally {
      pageDelivery.delayed = 0;
      release();
    }
    await settle(260);
    expect(draft()?.reviewComments ?? []).toHaveLength(0);
  });
}

it(
  "refuses a 201st context record before changing a valid draft",
  { timeout: 30_000 },
  async () => {
    using _pdf = forcePdfJsViewer();
    const app = await openApp(["context-limit"]);
    const ref = app.refs[0]!;
    using _env = app.environment;
    using _files = docServer({ "one.pdf": makePdf([{ lines: ["Extra quote"] }]) });
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    useRightPanelStore.getState().openFile(ref, "one.pdf");
    const layer = await waitForReadyLayer(0, "Extra quote");
    const comments = Array.from({ length: COMPOSER_CONTEXT_MAX_RECORDS }, (_, i) =>
      buildDocumentReviewComment({
        attached: false,
        filePath: "a.pdf",
        rangeLabel: "p. 1",
        text: "Line " + i,
      }),
    );
    useComposerDraftStore.getState().setReviewComments(ref, comments);
    const draft = () => useComposerDraftStore.getState().getComposerDraft(ref)!;
    const before = draft().prompt;
    const context = () =>
      buildMessageContext({
        terminalContexts: [],
        previewAnnotations: [],
        reviewComments: draft().reviewComments,
      })!;
    const decode = Schema.decodeUnknownSync(OrchestrationMessageContext);
    expect(decode(context()).records).toHaveLength(COMPOSER_CONTEXT_MAX_RECORDS);
    await settle(450);
    const { node } = findTextNode(layer, "Extra quote");
    selectRangeWithPointer(layer, node, 0, node, node.length);
    await see(toolbar).toBeVisible();
    await addPassage();
    await settle();
    expect(draft().reviewComments).toHaveLength(COMPOSER_CONTEXT_MAX_RECORDS);
    expect(decode(context()).records).toHaveLength(COMPOSER_CONTEXT_MAX_RECORDS);
    expect(draft().prompt).toBe(before);
    await see(toolbar.getByRole("alert")).toBeVisible();
  },
);

it("keeps every paragraph on unmounted Word pages", { timeout: 30_000 }, async () => {
  const app = await openApp(["word-all"], 400);
  const ref = app.refs[0]!;
  using _env = app.environment;
  using _files = docServer({ "all.docx": makeMultiPageDocx(6) });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  useRightPanelStore.getState().openFile(ref, "all.docx");
  const layer = await waitForReadyLayer(0, "WPAGE-1-START");
  await settle(350);
  expect(document.querySelector('[data-document-page="5"] [data-document-text-layer]')).toBeNull();
  layer.closest<HTMLElement>("[data-office-pages]")!.focus();
  await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
  await see(toolbar).toBeVisible();
  await addPassage();
  const comments = () =>
    useComposerDraftStore.getState().getComposerDraft(ref)?.reviewComments ?? [];
  await vi.waitFor(() => expect(comments()).toHaveLength(1), WAIT);
  const expected = [1, 2, 3, 4, 5, 6].flatMap((n) => [
    `WPAGE-${n}-START Clause ${n}.1 requirement.`,
    `Word page ${n} middle specification paragraph.`,
    `WPAGE-${n}-END End of word clause ${n}.`,
  ]);
  expect(comments()[0]!.rangeLabel).toBe("pp. 1–6");
  expect(comments()[0]!.diff.trim()).toBe(expected.join("\n"));
});

it(
  "preserves an unfinished indented draft when removing a quote with Backspace",
  { timeout: 30_000 },
  async () => {
    using _pdf = forcePdfJsViewer();
    const app = await openApp(["untouched"]);
    const ref = app.refs[0]!;
    using _env = app.environment;
    using _files = docServer({ "indent.pdf": makePdf([{ lines: ["Pressure limit"] }]) });
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    useRightPanelStore.getState().openFile(ref, "indent.pdf");
    const layer = await waitForReadyLayer(0, "Pressure limit");
    const draft = () => useComposerDraftStore.getState().getComposerDraft(ref)!;
    await userEvent.click(composer);
    await userEvent.keyboard("Check conditions{Shift>}{Enter}{/Shift}{Shift>}{Enter}{/Shift}    ");
    const prompt = "Check conditions\n\n    ";
    await vi.waitFor(() => expect(draft()?.prompt).toBe(prompt), WAIT);
    const { node } = findTextNode(layer, "Pressure limit");
    selectRangeWithPointer(layer, node, 0, node, node.length);
    await see(toolbar).toBeVisible();
    await addPassage();
    await vi.waitFor(() => expect(draft().reviewComments).toHaveLength(1), WAIT);
    expect(draft().prompt.startsWith(prompt)).toBe(true);
    await userEvent.click(composer);
    const toEnd = /Mac/i.test(navigator.platform)
      ? "{Meta>}{ArrowDown}{/Meta}"
      : "{Control>}{End}{/Control}";
    await userEvent.keyboard(toEnd);
    for (let i = 0; i < 3 && draft().reviewComments.length > 0; i += 1) {
      await userEvent.keyboard("{Backspace}");
      await settle(100);
    }
    await vi.waitFor(() => expect(draft().reviewComments).toHaveLength(0), WAIT);
    expect(draft().prompt).toBe(prompt);
  },
);

for (const change of ["PDF resize", "Word resize", "PDF zoom"] as const) {
  it(
    `offers an action for a new visible selection completed after mid-drag ${change}`,
    { timeout: 25_000 },
    async () => {
      using _pdf = forcePdfJsViewer();
      const word = change === "Word resize";
      const app = await openApp([change.replace(" ", "-")], 750);
      const ref = app.refs[0]!;
      using _env = app.environment;
      const name = change.replace(" ", "-") + (word ? ".docx" : ".pdf");
      using _files = docServer({ [name]: word ? makeMultiPageDocx(6) : makeMultiPagePdf(6, 9) });
      await using _app = await render(<AppRoot router={app.router} />, { router: false });
      await see(composer).toBeVisible();
      useRightPanelStore.getState().openFile(ref, name);
      const layer = await waitForReadyLayer(0, "PAGE-1-START");
      await settle(350);
      const move = async (root: Element, needle: string, x?: number) => {
        const element = findTextNode(root, needle).node.parentElement!;
        const box = element.getBoundingClientRect();
        await userEvent.hover(element, {
          position: { x: x ?? box.width / 2, y: box.height / 2 },
          force: true,
        });
        return element;
      };
      const start = await move(layer, "PAGE-1-START", 21);
      await commands.pointerDown();
      try {
        await move(layer, word ? "middle" : "line 4");
        await settle();
        expect(window.getSelection()!.toString()).toContain("requirement");
        if (change === "PDF zoom") {
          const box = start.getBoundingClientRect();
          start.dispatchEvent(
            new WheelEvent("wheel", {
              bubbles: true,
              cancelable: true,
              ctrlKey: true,
              deltaY: -12,
              clientX: box.x,
              clientY: box.y,
            }),
          );
        } else {
          await page.viewport(1320, 650);
        }
        await settle(370);
        await move(await waitForReadyLayer(0, "PAGE-1-START"), "PAGE-1-END", 40);
        await settle(110);
      } finally {
        await commands.pointerUp();
      }
      const selected = window.getSelection()!;
      expect(selected.toString()).toContain("PAGE-1-END");
      expect(selected.getRangeAt(0).getBoundingClientRect().width).toBeGreaterThan(0);
      await expect.element(toolbar, { timeout: 1700 }).toBeVisible();
    },
  );
}
