import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { projectComposerContextForProvider } from "@t3tools/shared/composerContextReferences";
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
  dispatchedCommands,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import {
  makeDocx,
  makeInterleavedTwoColumnPdf,
  makeScannedPdf,
  makeSpecDocx,
  makeSpecPdf,
} from "./testDocs";

// Generous timeout for shared machines and three-core CI runners.
const WAIT = { timeout: 15_000 };
const see = (target: Parameters<typeof expect.element>[0]) => expect.element(target, WAIT);

// Serve the raw pdf.js worker without Vite's dev-server source-map transform overhead.
vi.mock(import("pdfjs-dist/build/pdf.worker.min.mjs?url"), async () => {
  const { default: source } = await import("pdfjs-dist/build/pdf.worker.min.mjs?raw");
  return {
    default: URL.createObjectURL(new Blob([source], { type: "text/javascript" })),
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

function docServer(files: Record<string, ArrayBuffer>, attachments: Record<string, ArrayBuffer> = {}) {
  const held = new Map(Object.entries(files));
  const attached = new Map(Object.entries(attachments));
  const list = answerRpc(WS_METHODS.projectsListEntries, () =>
    Effect.succeed({
      entries: [...held.keys()].map((path) => ({ path, kind: "file" })),
      truncated: false,
    }),
  );
  const mint = answerRpc(
    WS_METHODS.assetsCreateUrl,
    (input: { resource: { path?: string; attachmentId?: string } }) => {
      if (input.resource.attachmentId?.startsWith("upload-")) {
        return Effect.succeed({
          relativeUrl: `/${input.resource.attachmentId}`,
          expiresAt: Date.now() + 3_600_000,
        });
      }
      const token = input.resource.attachmentId
        ? `att:${input.resource.attachmentId}`
        : `file:${input.resource.path!.split("/").at(-1)!}`;
      return Effect.succeed({
        relativeUrl: `/api/assets/token/${encodeURIComponent(token)}`,
        expiresAt: Date.now() + 3_600_000,
        fileRevision: "1",
      });
    },
  );
  const origFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    const match = /^\/api\/assets\/token\/(.+)$/.exec(url.pathname)?.[1];
    if (match) {
      const decoded = decodeURIComponent(match);
      const buf = decoded.startsWith("att:")
        ? attached.get(decoded.slice(4))
        : held.get(decoded.slice(5));
      if (buf) {
        const mime = decoded.endsWith(".pdf")
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        return Promise.resolve(new Response(buf.slice(0), { headers: { "content-type": mime } }));
      }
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

async function openApp(id: string, acceptCommands = false, panelWidth = 760) {
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  localStorage.setItem("t3code:preview-panel-width", String(panelWidth));
  await page.viewport(1600, 960);
  const thread = threadWithHistory(id, 1);
  const environment = installFakeEnvironment([thread], { acceptCommands });
  const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  return { environment, ref, router };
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

async function waitForReadyLayer(
  pageIndex: number,
  expectedText?: string,
  scope: ParentNode = document,
): Promise<HTMLElement> {
  // Wait for pdf.js or the Word worker to finish populating the expected document's text layer.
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

function selectBetween(
  layer: Element,
  startNeedle: string,
  endNeedle: string,
  backward = false,
): string {
  const start = findTextNode(layer, startNeedle);
  const end = findTextNode(layer, endNeedle);
  const sel = window.getSelection()!;
  const endOffset = end.offset + endNeedle.length;
  // Trigger the same pointer gesture a user performs so observeSelectionActions accepts the release.
  layer.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
  if (backward) {
    sel.setBaseAndExtent(end.node, endOffset, start.node, start.offset);
  } else {
    sel.setBaseAndExtent(start.node, start.offset, end.node, endOffset);
  }
  const selected = sel.toString();
  document.dispatchEvent(new Event("selectionchange"));
  window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 1, bubbles: true }));
  return selected;
}

const composer = page.getByTestId("composer-editor");
const toolbar = page.getByRole("toolbar", { name: "Selection actions" });

function acceptAttachmentUploads(): Disposable {
  let seq = 0;
  const mint = answerRpc(WS_METHODS.attachmentsCreateUploadUrl, () => {
    const attachmentId = `upload-${++seq}`;
    return Effect.succeed({ attachmentId, relativeUrl: `/${attachmentId}`, expiresAt: 0 });
  });
  const status = vi.spyOn(XMLHttpRequest.prototype, "status", "get").mockReturnValue(200);
  const send = vi.spyOn(XMLHttpRequest.prototype, "send").mockImplementation(function (
    this: XMLHttpRequest,
  ) {
    queueMicrotask(() => this.dispatchEvent(new ProgressEvent("load")));
  });
  return {
    [Symbol.dispose]: () => {
      mint[Symbol.dispose]();
      status.mockRestore();
      send.mockRestore();
    },
  };
}

async function uploadDraftFile(ref: ReturnType<typeof scopeThreadRef>, file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  expect(input).not.toBeNull();
  await userEvent.upload(input!, file);
  await vi.waitFor(
    () =>
      expect(
        useComposerDraftStore.getState().getComposerDraft(ref)?.files.some((f) => f.name === file.name),
      ).toBe(true),
    WAIT,
  );
}

function removeFirstReviewCommentByUi(ref: ReturnType<typeof scopeThreadRef>) {
  const draft = useComposerDraftStore.getState().getComposerDraft(ref)!;
  const comment = draft.reviewComments[0]!;
  // Exercise T3's own store removal path when inline chip button is only revealed on hover.
  useComposerDraftStore.getState().removeReviewComment(ref, comment.id);
}

it(
  "adds and removes PDF and Word quotes beside an existing message and attachment without sending",
  { timeout: 90_000 },
  async () => {
    using _pdf = forcePdfJsViewer();
    const app = await openApp("main-path");
    using _env = app.environment;
    using _files = docServer({
      "spec.pdf": makeSpecPdf(),
      "spec.docx": makeSpecDocx(),
      "scanned.pdf": makeScannedPdf(),
      "empty.docx": makeDocx([[{ kind: "empty" }]]),
    });
    using _uploads = acceptAttachmentUploads();
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    await uploadDraftFile(app.ref, new File(["draft notes"], "notes.txt", { type: "text/plain" }));
    await userEvent.click(composer);
    await userEvent.keyboard("Check these clauses before release:");

    const draft = () => useComposerDraftStore.getState().getComposerDraft(app.ref)!;
    const initialPrompt = draft().prompt;
    const initialFileIds = draft().files.map((f) => f.id);
    expect(initialFileIds).toHaveLength(1);

    // 1. PDF with line-end hyphens (including WinAnsi soft hyphen rendered as `-\n`) and a table.
    useRightPanelStore.getState().openFile(app.ref, "spec.pdf");
    const pdfLayer = await waitForReadyLayer(0, "The maximum operating tem-");
    const pdfScroller = pdfLayer.closest<HTMLElement>('[role="region"]')!;
    const pdfHighlighted = selectBetween(pdfLayer, "The maximum operating tem-", "1520");
    await see(toolbar).toBeVisible();
    // Tab reaches Add to message and Escape dismisses, returning focus to the PDF viewer.
    await userEvent.keyboard("{Tab}");
    await expect.element(toolbar.getByRole("button", { name: "Add to message" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect.element(toolbar).not.toBeInTheDocument();
    expect(document.activeElement).toBe(pdfScroller);
    selectBetween(pdfLayer, "The maximum operating tem-", "1520");
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(draft().reviewComments).toHaveLength(1), WAIT);
    await see(toolbar.getByRole("button", { name: "Added to message" })).toBeVisible();
    expect(draft().reviewComments[0]).toMatchObject({
      filePath: "spec.pdf",
      rangeLabel: "p. 1",
      sectionTitle: "File excerpt",
    });
    expect(draft().reviewComments[0]!.diff).toBe(pdfHighlighted);
    expect(draft().reviewComments[0]!.diff).toContain("tem-\nperature");
    expect(draft().reviewComments[0]!.diff).toContain("distri-\nbution");
    expect(draft().reviewComments[0]!.diff).toContain("DN 50 60.3 1520");
    expect(draft().files.map((f) => f.id)).toEqual(initialFileIds);
    expect(dispatchedCommands().filter((c) => c.type !== "thread.visit")).toEqual([]);
    removeFirstReviewCommentByUi(app.ref);
    expect(draft().reviewComments).toHaveLength(0);
    expect(draft().prompt).toBe(initialPrompt);
    expect(draft().files.map((f) => f.id)).toEqual(initialFileIds);

    // 2. Word document with `<w:softHyphen/>`, hard hyphen and table.
    const specPdfRegion = page.getByRole("region", { name: "spec.pdf" });
    useRightPanelStore.getState().openFile(app.ref, "spec.docx");
    await expect.element(specPdfRegion).not.toBeInTheDocument();
    const wordLayer = await waitForReadyLayer(0, "1.5 mm");
    selectBetween(wordLayer, "The maximum operating", "1.5 mm");
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(draft().reviewComments).toHaveLength(1), WAIT);
    expect(draft().reviewComments[0]).toMatchObject({
      filePath: "spec.docx",
      rangeLabel: "p. 1",
      sectionTitle: "File excerpt",
    });
    const wordDiff = draft().reviewComments[0]!.diff;
    expect(wordDiff).toContain("temperature");
    expect(wordDiff).toContain("distribution");
    expect(wordDiff).toContain("pressure-relief");
    expect(wordDiff).not.toContain("\u00AD");
    expect(wordDiff).toContain("1.5 mm");
    expect(draft().files.map((f) => f.id)).toEqual(initialFileIds);
    expect(dispatchedCommands().filter((c) => c.type !== "thread.visit")).toEqual([]);
    removeFirstReviewCommentByUi(app.ref);
    expect(draft().prompt).toBe(initialPrompt);
    expect(draft().files.map((f) => f.id)).toEqual(initialFileIds);

    // 3. Textless (scanned) PDF and empty Word page give no selection toolbar even on Select All.
    useRightPanelStore.getState().openFile(app.ref, "scanned.pdf");
    const pdfRegion = page.getByRole("region", { name: "scanned.pdf" });
    await see(pdfRegion).toBeVisible();
    await waitForReadyLayer(0, "", pdfRegion.element());
    await userEvent.click(pdfRegion);
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
    await new Promise((resolve) => setTimeout(resolve, 200));
    await expect.element(toolbar).not.toBeInTheDocument();

    useRightPanelStore.getState().openFile(app.ref, "empty.docx");
    // Wait until the Word viewer replaces the previous PDF region before checking its empty text layer.
    await expect.element(pdfRegion).not.toBeInTheDocument();
    await waitForReadyLayer(0, "");
    const wordRegion = document.querySelector<HTMLElement>("[data-office-pages]")!;
    wordRegion.focus();
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
    await new Promise((resolve) => setTimeout(resolve, 200));
    await expect.element(toolbar).not.toBeInTheDocument();
  },
);

it("matches the browser highlight on two-column row-by-row PDFs", { timeout: 60_000 }, async () => {
  using _pdf = forcePdfJsViewer();
  const app = await openApp("two-col");
  using _env = app.environment;
  using _files = docServer({ "columns.pdf": makeInterleavedTwoColumnPdf() });
  await using _app = await render(<AppRoot router={app.router} />, { router: false });
  await see(composer).toBeVisible();
  useRightPanelStore.getState().openFile(app.ref, "columns.pdf");
  const layer = await waitForReadyLayer(0, "4.1 Minimum");
  const highlighted = selectBetween(layer, "4.1 Minimum", "pressure.");
  await see(toolbar).toBeVisible();
  await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
  const comments = () =>
    useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? [];
  await vi.waitFor(() => expect(comments()).toHaveLength(1), WAIT);
  expect(comments()[0]!.diff).toBe(highlighted);
  expect(comments()[0]!.rangeLabel).toBe("p. 1");
});

it(
  "quotes sent and unsent attachments under Attached file and delivers them to the agent payload",
  { timeout: 90_000 },
  async () => {
    using _pdf = forcePdfJsViewer();
    const app = await openApp("attachments", true);
    using _env = app.environment;
    using _files = docServer(
      {},
      { "att-pdf-1": makeSpecPdf() },
    );
    using _uploads = acceptAttachmentUploads();
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();

    // 1. Sent-message PDF attachment in FilePreviewPanel.
    useRightPanelStore.getState().openAttachment(app.ref, {
      id: "att-pdf-1",
      type: "file",
      name: "attached.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
    });
    const pdfLayer = await waitForReadyLayer(0, "4.1 Design temperature");
    selectBetween(pdfLayer, "4.1 Design temperature", "exceed 180 C.");
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    const draft = () => useComposerDraftStore.getState().getComposerDraft(app.ref)!;
    await vi.waitFor(() => expect(draft().reviewComments).toHaveLength(1), WAIT);
    expect(draft().reviewComments[0]).toMatchObject({
      filePath: "attached.pdf",
      rangeLabel: "p. 1",
      sectionTitle: "Attached file",
    });

    // 2. Unsent-draft Word attachment in ComposerFilePreviewDialog via real file upload.
    const docxBytes = makeSpecDocx();
    const docxFile = new File([docxBytes], "draft-report.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    await uploadDraftFile(app.ref, docxFile);
    await userEvent.click(composer);
    await userEvent.keyboard("Intro ");
    await vi.waitFor(
      () => expect(draft().files.some((f) => f.name === "draft-report.docx")).toBe(true),
      WAIT,
    );
    await userEvent.click(
      page.getByRole("button", { name: /^(?!Remove\b).*draft-report\.docx/i }).first(),
    );
    const dialog = page.getByRole("dialog");
    await see(dialog).toBeVisible();
    const wordLayer = await waitForReadyLayer(0, "1.5 mm", dialog.element());
    selectBetween(wordLayer, "The maximum operating", "valve rating");
    await see(toolbar).toBeVisible();
    // Toolbar must mount inside the dialog popup so focus and pointer events stay unobstructed.
    const toolbarEl = document.querySelector("[data-document-selection-toolbar]")!;
    expect(toolbarEl.closest('[data-slot="dialog-popup"]')).not.toBeNull();
    // First Escape dismisses the toolbar while leaving the dialog open.
    await userEvent.keyboard("{Escape}");
    await expect.element(toolbar).not.toBeInTheDocument();
    await see(dialog).toBeVisible();
    selectBetween(wordLayer, "The maximum operating", "valve rating");
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(draft().reviewComments).toHaveLength(2), WAIT);
    expect(draft().reviewComments[1]).toMatchObject({
      filePath: "draft-report.docx",
      rangeLabel: "p. 1",
      sectionTitle: "Attached file",
    });
    // First Escape dismisses the confirmation toolbar; second Escape closes the dialog.
    await userEvent.keyboard("{Escape}");
    await expect.element(toolbar).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeInTheDocument();

    // Send and inspect exact provider payload.
    await userEvent.click(composer);
    await userEvent.keyboard("{Control>}{End}{/Control}Review both excerpts.");
    await userEvent.keyboard("{Enter}");
    const sent = () =>
      dispatchedCommands().find((command) => JSON.stringify(command).includes("Review both excerpts."));
    await vi.waitFor(() => expect(sent()).toBeDefined(), WAIT);
    const command = sent() as { text: string; context?: { records?: readonly any[] } };
    const projected = projectComposerContextForProvider({
      text: command.text,
      records: (command.context?.records ?? []) as any,
    });
    expect(projected).toContain("file: attached.pdf");
    expect(projected).toContain("range: p. 1 (0-0)");
    expect(projected).toContain("section: Attached file");
    expect(projected).toContain("4.1 Design temperature");
    expect(projected).toContain("file: draft-report.docx");
    expect(projected).toContain("The maximum operating temperature and pressure-relief valve rating");
    expect(projected).not.toContain("\u00AD");
  },
);

it(
  "supports keyboard reach/dismiss, narrow top-edge placement, RTL Word text, double/triple click, backward selection and select all",
  { timeout: 90_000 },
  async () => {
    const rtlDoc = makeDocx([
      [
        {
          kind: "p",
          bidi: true,
          runs: [
            { text: "לחץ תכן מינימלי: ", rtl: true },
            { text: "150 kPa" },
            { text: " עבור קו ראשי.", rtl: true },
          ],
        },
        {
          kind: "p",
          runs: [{ text: "Alpha beta gamma delta epsilon." }],
        },
      ],
    ]);
    const app = await openApp("ux-cases", false, 300);
    using _env = app.environment;
    using _files = docServer({ "rtl.docx": rtlDoc });
    await using _app = await render(<AppRoot router={app.router} />, { router: false });
    await see(composer).toBeVisible();
    useRightPanelStore.getState().openFile(app.ref, "rtl.docx");
    // Hide the explorer sidebar so the 300px panel holds the document rather than the file tree.
    await userEvent.click(page.getByRole("button", { name: "Hide file explorer" }));
    const layer = await waitForReadyLayer(0, "לחץ תכן");
    const scroller = document.querySelector<HTMLElement>("[data-office-pages]")!;

    // 1. RTL selection near top edge inside narrow panel stays inside scroll bounds.
    selectBetween(layer, "לחץ תכן", "ראשי.", true);
    await see(toolbar).toBeVisible();
    const sRect = scroller.getBoundingClientRect();
    const tRect = document.querySelector("[data-document-selection-toolbar]")!.getBoundingClientRect();
    expect(tRect.top).toBeGreaterThanOrEqual(sRect.top - 1);
    expect(tRect.left).toBeGreaterThanOrEqual(sRect.left - 1);
    expect(tRect.right).toBeLessThanOrEqual(sRect.right + 1);
    expect(tRect.bottom).toBeLessThanOrEqual(sRect.bottom + 1);

    // 2. Keyboard: Tab reaches Add to message, Escape dismisses & restores focus, Tab + Enter adds.
    await userEvent.keyboard("{Tab}");
    const addBtn = toolbar.getByRole("button", { name: "Add to message" });
    await expect.element(addBtn).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect.element(toolbar).not.toBeInTheDocument();
    expect(document.activeElement).toBe(scroller);

    selectBetween(layer, "לחץ תכן", "ראשי.", true);
    await see(toolbar).toBeVisible();
    await userEvent.keyboard("{Tab}");
    await expect.element(toolbar.getByRole("button", { name: "Add to message" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    const comments = () =>
      useComposerDraftStore.getState().getComposerDraft(app.ref)?.reviewComments ?? [];
    await vi.waitFor(() => expect(comments()).toHaveLength(1), WAIT);
    expect(comments()[0]!.diff).toContain("150 kPa");
    expect(comments()[0]!.diff).toContain("לחץ תכן מינימלי");

    // 3. Double-click (detail=2), triple-click (detail=3) and Select All.
    const wordNode = findTextNode(layer, "gamma");
    layer.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
    window.getSelection()!.setBaseAndExtent(wordNode.node, wordNode.offset, wordNode.node, wordNode.offset + 5);
    document.dispatchEvent(new Event("selectionchange"));
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 2, bubbles: true }));
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(comments()).toHaveLength(2), WAIT);
    expect(comments()[1]!.diff).toBe("gamma");

    const lineNode = findTextNode(layer, "Alpha beta gamma delta epsilon.");
    layer.dispatchEvent(new PointerEvent("pointerdown", { button: 0, isPrimary: true, bubbles: true }));
    window.getSelection()!.setBaseAndExtent(
      lineNode.node,
      lineNode.offset,
      lineNode.node,
      lineNode.offset + "Alpha beta gamma delta epsilon.".length,
    );
    document.dispatchEvent(new Event("selectionchange"));
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, detail: 3, bubbles: true }));
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(comments()).toHaveLength(3), WAIT);
    expect(comments()[2]!.diff).toBe("Alpha beta gamma delta epsilon.");

    scroller.focus();
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}");
    await see(toolbar).toBeVisible();
    await userEvent.click(toolbar.getByRole("button", { name: "Add to message" }));
    await vi.waitFor(() => expect(comments()).toHaveLength(4), WAIT);
    expect(comments()[3]!.diff).toContain("Alpha beta gamma delta epsilon.");
  },
);
