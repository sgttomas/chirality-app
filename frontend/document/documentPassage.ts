import { collectComposerContextReferences } from "@t3tools/shared/composerContextReferences";
import type { WordSpan } from "~/components/files/office/word-protocol";

const appendedReviewCommentBoundaries = new Map<string, "" | " " | "\n">();

/** Records the exact leading separator inserted when a review comment is appended to a prompt. */
export function recordAppendedReviewCommentBoundary(
  contextId: string,
  previousPrompt: string,
  nextPrompt: string,
  referenceText: string,
): void {
  const index = nextPrompt.lastIndexOf(referenceText);
  if (index < previousPrompt.length || !nextPrompt.startsWith(previousPrompt)) return;
  const prefix = nextPrompt.slice(previousPrompt.length, index);
  if (prefix === "" || prefix === " " || prefix === "\n") {
    appendedReviewCommentBoundaries.set(contextId, prefix);
  }
}

/** Drops recorded separator state when a review comment is removed outside `removeReviewComment`. */
export function clearAppendedReviewCommentBoundary(contextId: string): void {
  appendedReviewCommentBoundaries.delete(contextId);
}

/**
 * Removes an appended review-comment reference without trimming trailing blank lines or indentation
 * that belonged to the draft before the quote was added. Returns `null` for unrecorded ids.
 */
export function removeReviewCommentFromPrompt(prompt: string, contextId: string): string | null {
  const prefix = appendedReviewCommentBoundaries.get(contextId);
  if (prefix === undefined) return null;
  appendedReviewCommentBoundaries.delete(contextId);
  const occurrences = collectComposerContextReferences(prompt).filter(
    (candidate) => candidate.contextId === contextId,
  );
  if (occurrences.length === 0) return prompt;
  let result = prompt;
  for (const occurrence of [...occurrences].reverse()) {
    let { start, end } = occurrence;
    const hadTrailingSpace = result[end] === " ";
    if (hadTrailingSpace) end += 1;
    let consumedPrefix = false;
    if (end >= result.length && prefix !== "" && start >= prefix.length) {
      if (result.slice(start - prefix.length, start) === prefix) {
        start -= prefix.length;
        consumedPrefix = true;
      }
    }
    result = `${result.slice(0, start)}${result.slice(end)}`;
    if (!consumedPrefix && prefix !== "") {
      const nextRef = collectComposerContextReferences(result).find(
        (candidate) =>
          candidate.start === start && candidate.contextId.startsWith("review-comment_"),
      );
      if (nextRef && appendedReviewCommentBoundaries.get(nextRef.contextId) === "") {
        appendedReviewCommentBoundaries.set(nextRef.contextId, prefix);
      }
    }
  }
  return result;
}

export interface PageBoundary {
  readonly page: number;
  readonly offset: number;
}

export type ResolvedBoundary =
  | { readonly status: "exact"; readonly page: number; readonly offset: number; readonly pageText: string }
  | { readonly status: "loading"; readonly page: number }
  | { readonly status: "uncertain" };

export type PassageResult =
  | {
      readonly ok: true;
      readonly startPage: number;
      readonly endPage: number;
      readonly rangeLabel: string;
      readonly text: string;
    }
  | { readonly ok: false; readonly reason: "empty" | "read-failed" };

/** Drops invisible soft hyphens inside a word while keeping line-end hyphens and their breaks. */
export function stripInvisibleSoftHyphens(text: string): string {
  return text.replace(/\u00AD(?!\r?\n)/g, "");
}

/** Formats a 0-based page span as 1-based viewer page labels. */
export function formatPageRange(startPage: number, endPage: number): string {
  return startPage === endPage ? `p. ${startPage + 1}` : `pp. ${startPage + 1}–${endPage + 1}`;
}

/** Serializes Word text-layer spans exactly as `WordTextLayer` renders them in the DOM. */
export function wordPageText(spans: readonly WordSpan[]): string {
  let out = "";
  for (const span of spans) {
    out += span.text;
    if (span.after === "br") out += "\n";
    else if (span.after === "tab") out += "\t";
  }
  return out;
}

/** Joins page slices with a line break only where neither side already carries one. */
export function joinPageSlices(slices: readonly string[]): string {
  let out = "";
  for (const slice of slices) {
    if (!slice) continue;
    if (!out) {
      out = slice;
      continue;
    }
    if (out.endsWith("\n") || slice.startsWith("\n")) out += slice;
    else out += `\n${slice}`;
  }
  return out;
}

function measureSubtree(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) return (node as Text).data.length;
  if (node.nodeType !== Node.ELEMENT_NODE) return 0;
  const element = node as Element;
  if (element.classList.contains("endOfContent")) return 0;
  if (element.tagName === "BR") return 1;
  let total = 0;
  for (let i = 0; i < element.childNodes.length; i += 1) {
    total += measureSubtree(element.childNodes[i]!);
  }
  return total;
}

/** Reads the full DOM text of a PDF or Word text layer, skipping pdf.js's `.endOfContent` helper. */
export function extractLayerText(layer: Element): string {
  let out = "";
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node as Text).data;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    if (element.classList.contains("endOfContent")) return;
    if (element.tagName === "BR") {
      out += "\n";
      return;
    }
    for (let i = 0; i < element.childNodes.length; i += 1) {
      visit(element.childNodes[i]!);
    }
  };
  for (let i = 0; i < layer.childNodes.length; i += 1) {
    visit(layer.childNodes[i]!);
  }
  return out;
}

/** Computes a UTF-16 offset within `extractLayerText(layer)` for a DOM selection endpoint. */
export function offsetInLayer(layer: Element, container: Node, offset: number): number | null {
  if (!layer.contains(container)) return null;
  let total = 0;
  const walk = (node: Node): number | null => {
    if (node === container) {
      if (node.nodeType === Node.TEXT_NODE) {
        return total + Math.max(0, Math.min(offset, (node as Text).data.length));
      }
      const limit = Math.max(0, Math.min(offset, node.childNodes.length));
      for (let i = 0; i < limit; i += 1) {
        total += measureSubtree(node.childNodes[i]!);
      }
      return total;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      total += (node as Text).data.length;
      return null;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const element = node as Element;
    if (element.classList.contains("endOfContent")) {
      return element.contains(container) ? total : null;
    }
    if (element.tagName === "BR") {
      total += 1;
      return null;
    }
    for (let i = 0; i < element.childNodes.length; i += 1) {
      const found = walk(element.childNodes[i]!);
      if (found !== null) return found;
    }
    return null;
  };
  return walk(layer);
}

interface MountedPage {
  readonly page: number;
  readonly element: HTMLElement;
  readonly layer: HTMLElement | null;
  readonly ready: boolean;
}

function readMountedPages(container: HTMLElement): MountedPage[] {
  const nodes = container.querySelectorAll<HTMLElement>("[data-document-page]");
  const mounted: MountedPage[] = [];
  for (const element of nodes) {
    const raw = element.dataset.documentPage;
    if (raw === undefined) continue;
    const page = Number(raw);
    if (!Number.isInteger(page) || page < 0) continue;
    const layer = element.querySelector<HTMLElement>("[data-document-text-layer]");
    mounted.push({
      page,
      element,
      layer,
      ready: layer !== null && layer.dataset.documentTextReady === "true",
    });
  }
  mounted.sort((a, b) => a.page - b.page);
  return mounted;
}

/** Collects text for every currently mounted ready page. */
export function collectMountedPageTexts(container: HTMLElement): Map<number, string> {
  const map = new Map<number, string>();
  for (const entry of readMountedPages(container)) {
    if (entry.ready && entry.layer) map.set(entry.page, extractLayerText(entry.layer));
  }
  return map;
}

/** Reports whether the viewer currently holds a mounted text layer for `page`. */
export function hasMountedTextLayer(container: HTMLElement, page: number): boolean {
  return (
    container.querySelector(`[data-document-page="${page}"] [data-document-text-layer]`) !== null
  );
}

/** Compares two connected DOM boundary points, returning `null` if ordering cannot be determined. */
export function compareDomBoundaryOrder(
  aNode: Node,
  aOffset: number,
  bNode: Node,
  bOffset: number,
): number | null {
  if (!aNode.isConnected || !bNode.isConnected) return null;
  const doc = aNode.ownerDocument;
  if (!doc || doc !== bNode.ownerDocument) return null;
  try {
    const a = doc.createRange();
    a.setStart(aNode, aOffset);
    a.collapse(true);
    const b = doc.createRange();
    b.setStart(bNode, bOffset);
    b.collapse(true);
    return a.compareBoundaryPoints(Range.START_TO_START, b);
  } catch {
    return null;
  }
}

function compareDomPosition(a: Node, b: Node): number {
  const pos = a.compareDocumentPosition(b);
  if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
  if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
  return 0;
}

function resolvePointOnPage(entry: MountedPage, node: Node, offset: number): ResolvedBoundary {
  if (!entry.layer) return { status: "uncertain" };
  if (!entry.ready) return { status: "loading", page: entry.page };
  const pageText = extractLayerText(entry.layer);
  if (entry.layer.contains(node)) {
    const localOffset = offsetInLayer(entry.layer, node, offset);
    if (localOffset === null) return { status: "uncertain" };
    return { status: "exact", page: entry.page, offset: localOffset, pageText };
  }
  const ref = node.nodeType === Node.ELEMENT_NODE ? (node.childNodes[offset] ?? null) : node;
  if (ref && compareDomPosition(ref, entry.layer) <= 0) {
    return { status: "exact", page: entry.page, offset: 0, pageText };
  }
  if (!ref && compareDomPosition(node, entry.layer) < 0) {
    return { status: "exact", page: entry.page, offset: 0, pageText };
  }
  return { status: "exact", page: entry.page, offset: pageText.length, pageText };
}

/** Resolves a DOM selection endpoint to a document page and offset, or reports loading/uncertain. */
export function resolveDocumentBoundary(
  container: HTMLElement,
  node: Node,
  offset: number,
  pageCount: number,
  side: "start" | "end",
): ResolvedBoundary {
  if (pageCount <= 0 || !container.contains(node)) return { status: "uncertain" };
  const allMounted = readMountedPages(container);
  if (allMounted.length === 0) return { status: "uncertain" };

  const owner =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element).closest<HTMLElement>("[data-document-page]")
      : node.parentElement?.closest<HTMLElement>("[data-document-page]");
  if (owner && container.contains(owner)) {
    const match = allMounted.find((entry) => entry.element === owner);
    return match ? resolvePointOnPage(match, node, offset) : { status: "uncertain" };
  }

  const mounted = allMounted.filter((entry) => entry.layer !== null);
  if (mounted.length === 0) return { status: "uncertain" };

  const probe = (pageEl: HTMLElement): number => {
    if (node.nodeType === Node.ELEMENT_NODE && node.contains(pageEl)) {
      const children = node.childNodes;
      for (let i = 0; i < children.length; i += 1) {
        if (children[i]!.contains(pageEl)) return offset <= i ? -1 : 1;
      }
    }
    const target = node.nodeType === Node.ELEMENT_NODE ? (node.childNodes[offset] ?? null) : node;
    if (target) {
      return compareDomPosition(target, pageEl) <= 0 ? -1 : 1;
    }
    return compareDomPosition(node, pageEl) < 0 ? -1 : 1;
  };

  let prev: MountedPage | null = null;
  let next: MountedPage | null = null;
  for (const entry of mounted) {
    if (probe(entry.element) < 0) {
      next = entry;
      break;
    }
    prev = entry;
  }

  if (!prev && next) {
    if (next.page !== 0) return { status: "uncertain" };
    if (!next.ready || !next.layer) return { status: "loading", page: 0 };
    return { status: "exact", page: 0, offset: 0, pageText: extractLayerText(next.layer) };
  }
  if (prev && !next) {
    if (prev.page !== pageCount - 1) return { status: "uncertain" };
    if (!prev.ready || !prev.layer) return { status: "loading", page: prev.page };
    const pageText = extractLayerText(prev.layer);
    return { status: "exact", page: prev.page, offset: pageText.length, pageText };
  }
  if (prev && next) {
    if (next.page !== prev.page + 1) return { status: "uncertain" };
    const chosen = side === "start" ? next : prev;
    if (!chosen.ready || !chosen.layer) return { status: "loading", page: chosen.page };
    const pageText = extractLayerText(chosen.layer);
    return {
      status: "exact",
      page: chosen.page,
      offset: side === "start" ? 0 : pageText.length,
      pageText,
    };
  }
  return { status: "uncertain" };
}

function compareBoundaries(a: PageBoundary, b: PageBoundary): number {
  return a.page !== b.page ? a.page - b.page : a.offset - b.offset;
}

/** Assembles exact text across one or more pages, fetching unmounted pages from the engine. */
export async function assemblePassage(input: {
  readonly start: PageBoundary;
  readonly end: PageBoundary;
  readonly mountedPages: ReadonlyMap<number, string>;
  readonly readPage: (page: number, signal: AbortSignal) => Promise<string>;
  readonly signal: AbortSignal;
}): Promise<PassageResult> {
  const ordered =
    compareBoundaries(input.start, input.end) <= 0
      ? ([input.start, input.end] as const)
      : ([input.end, input.start] as const);
  let startPage = ordered[0].page;
  let startOffset = ordered[0].offset;
  let endPage = ordered[1].page;
  let endOffset = ordered[1].offset;

  const pageTexts = new Map<number, string>(input.mountedPages);
  const ensurePage = async (page: number): Promise<string | null> => {
    const cached = pageTexts.get(page);
    if (cached !== undefined) return cached;
    try {
      const fetched = await input.readPage(page, input.signal);
      if (input.signal.aborted) return null;
      pageTexts.set(page, fetched);
      return fetched;
    } catch {
      return null;
    }
  };

  for (let page = startPage; page <= endPage; page += 1) {
    if (input.signal.aborted) return { ok: false, reason: "read-failed" };
    const text = await ensurePage(page);
    if (text === null) return { ok: false, reason: "read-failed" };
  }

  // Trim edge pages whose selected slice carries no characters (e.g. ending right at offset 0).
  while (startPage < endPage) {
    const endText = pageTexts.get(endPage) ?? "";
    const endSlice = endText.slice(0, Math.max(0, Math.min(endOffset, endText.length)));
    if (endSlice.length === 0 || /^[\r\n]+$/.test(endSlice)) {
      endPage -= 1;
      endOffset = (pageTexts.get(endPage) ?? "").length;
    } else {
      break;
    }
  }
  while (startPage < endPage) {
    const startText = pageTexts.get(startPage) ?? "";
    const startSlice = startText.slice(Math.max(0, Math.min(startOffset, startText.length)));
    if (startSlice.length === 0 || /^[\r\n]+$/.test(startSlice)) {
      startPage += 1;
      startOffset = 0;
    } else {
      break;
    }
  }

  const slices: string[] = [];
  for (let page = startPage; page <= endPage; page += 1) {
    const full = pageTexts.get(page) ?? "";
    if (startPage === endPage) {
      const lo = Math.max(0, Math.min(startOffset, full.length));
      const hi = Math.max(lo, Math.min(endOffset, full.length));
      slices.push(full.slice(lo, hi));
    } else if (page === startPage) {
      slices.push(full.slice(Math.max(0, Math.min(startOffset, full.length))));
    } else if (page === endPage) {
      slices.push(full.slice(0, Math.max(0, Math.min(endOffset, full.length))));
    } else {
      slices.push(full);
    }
  }

  const text = stripInvisibleSoftHyphens(joinPageSlices(slices));
  if (!text.trim()) return { ok: false, reason: "empty" };
  return {
    ok: true,
    startPage,
    endPage,
    rangeLabel: formatPageRange(startPage, endPage),
    text,
  };
}
