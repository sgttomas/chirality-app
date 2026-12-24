import { isSelectionRectVisible, type SelectionPoint } from "~/lib/selectionActions";
import {
  collectMountedPageTexts,
  compareDomBoundaryOrder,
  hasMountedTextLayer,
  resolveDocumentBoundary,
  type ResolvedBoundary,
} from "./documentPassage";

export interface DocumentTextSource {
  readonly instance: object;
  readonly pageCount: number;
  readonly laidOut: boolean;
  readonly layoutKey: string | number;
  readonly readPage: (index: number, signal: AbortSignal) => Promise<string>;
}

export type RectBox = { left: number; top: number; right: number; bottom: number };

export interface SavedEndpoint {
  readonly boundary: Extract<ResolvedBoundary, { status: "exact" }>;
  readonly node: Node;
}

export interface SelectionSnapshot {
  readonly anchor: ResolvedBoundary;
  readonly focus: ResolvedBoundary;
  readonly selectAll: boolean;
  readonly mountedPages: ReadonlyMap<number, string>;
  readonly placement: {
    readonly bounds: RectBox;
    readonly selection: { readonly top: number; readonly bottom: number };
    readonly anchorLeft: number;
    readonly release: SelectionPoint | null;
  };
}

export function visibleSelectionRects(range: Range, bounds: RectBox): RectBox[] {
  const rects: RectBox[] = [];
  for (const rect of Array.from(range.getClientRects())) {
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (isSelectionRectVisible(rect, [bounds])) {
      rects.push({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
    }
  }
  return rects;
}

export function hasVisibleNonWhitespaceText(
  doc: Document,
  range: Range,
  bounds: RectBox,
  root: HTMLElement,
): boolean {
  const common = range.commonAncestorContainer;
  if (!root.contains(common) && !common.contains(root)) return false;
  const walker = doc.createTreeWalker(common, NodeFilter.SHOW_TEXT);
  let node = common.nodeType === Node.TEXT_NODE ? common : walker.nextNode();
  for (; node; node = walker.nextNode()) {
    if (!root.contains(node) || !range.intersectsNode(node)) continue;
    const parent = node.parentElement;
    if (parent?.closest(".endOfContent")) continue;
    if (parent && !parent.closest("[data-document-text-layer]")) continue;
    const fragment = doc.createRange();
    fragment.selectNodeContents(node);
    if (node === range.startContainer) fragment.setStart(node, range.startOffset);
    if (node === range.endContainer) fragment.setEnd(node, range.endOffset);
    if (!fragment.toString().trim()) continue;
    if (Array.from(fragment.getClientRects()).some((rect) => isSelectionRectVisible(rect, [bounds]))) {
      return true;
    }
  }
  return false;
}

export function isSelectAllRange(range: Range, rootEl: HTMLElement, scrollEl: HTMLElement): boolean {
  const matchesContainer = (el: HTMLElement) =>
    range.startContainer === el &&
    range.endContainer === el &&
    range.startOffset === 0 &&
    range.endOffset >= el.childNodes.length &&
    el.childNodes.length > 0;
  return matchesContainer(rootEl) || matchesContainer(scrollEl);
}

function directionAgrees(
  savedPage: number,
  livePage: number,
  side: "anchor" | "focus",
  liveOrder: number | null,
): boolean {
  if (savedPage === livePage || liveOrder === null) return true;
  if (side === "anchor") {
    return savedPage < livePage ? liveOrder <= 0 : liveOrder >= 0;
  }
  return savedPage > livePage ? liveOrder <= 0 : liveOrder >= 0;
}

export interface CaptureResult {
  readonly snapshot: SelectionSnapshot | null;
  readonly clearAnchor: boolean;
  readonly clearFocus: boolean;
  readonly nextAnchor: SavedEndpoint | null;
  readonly nextFocus: SavedEndpoint | null;
}

/** Captures the visible highlight together with unmounted virtualized endpoints when trustworthy. */
export function captureDocumentSelection(input: {
  readonly doc: Document;
  readonly sel: Selection | null;
  readonly rootEl: HTMLElement;
  readonly scrollEl: HTMLElement;
  readonly pageCount: number;
  readonly release: SelectionPoint | null;
  readonly savedAnchor: SavedEndpoint | null;
  readonly savedFocus: SavedEndpoint | null;
}): CaptureResult {
  const { doc, sel, rootEl, scrollEl, pageCount, release, savedAnchor, savedFocus } = input;
  const empty = {
    snapshot: null,
    clearAnchor: false,
    clearFocus: false,
    nextAnchor: null,
    nextFocus: null,
  };
  if (!sel || sel.rangeCount === 0 || !sel.anchorNode || !sel.focusNode) {
    return { ...empty, clearAnchor: true, clearFocus: true };
  }
  const range = sel.getRangeAt(0);
  const selectAll = isSelectAllRange(range, rootEl, scrollEl);
  const anchorPageRemounted =
    savedAnchor !== null && hasMountedTextLayer(scrollEl, savedAnchor.boundary.page);
  const focusPageRemounted =
    savedFocus !== null && hasMountedTextLayer(scrollEl, savedFocus.boundary.page);

  const candidateAnchor =
    savedAnchor && !savedAnchor.node.isConnected && !anchorPageRemounted ? savedAnchor : null;
  const candidateFocus =
    savedFocus && !savedFocus.node.isConnected && !focusPageRemounted ? savedFocus : null;

  const anchorInside = scrollEl.contains(sel.anchorNode);
  const focusInside = scrollEl.contains(sel.focusNode);
  if (!selectAll) {
    if (!candidateAnchor && !candidateFocus) {
      if (sel.isCollapsed || !anchorInside || !focusInside) {
        return {
          ...empty,
          clearAnchor: anchorPageRemounted || sel.isCollapsed,
          clearFocus: focusPageRemounted || sel.isCollapsed,
        };
      }
    } else if (
      (!candidateAnchor && !anchorInside) ||
      (!candidateFocus && !focusInside)
    ) {
      return {
        ...empty,
        clearAnchor: anchorPageRemounted,
        clearFocus: focusPageRemounted,
      };
    }
  }

  const bounds = scrollEl.getBoundingClientRect();
  const mountedPages = collectMountedPageTexts(scrollEl);
  if (selectAll) {
    const anyMountedText = Array.from(mountedPages.values()).some((text) => text.trim().length > 0);
    if (!anyMountedText && mountedPages.size >= pageCount) {
      return { ...empty, clearAnchor: true, clearFocus: true };
    }
    if (!anyMountedText && !hasVisibleNonWhitespaceText(doc, range, bounds, scrollEl)) {
      const loading = Array.from(
        scrollEl.querySelectorAll<HTMLElement>("[data-document-text-layer]"),
      ).some((layer) => layer.dataset.documentTextReady !== "true");
      if (!loading) return { ...empty, clearAnchor: true, clearFocus: true };
    }
  } else if (
    !candidateAnchor &&
    !candidateFocus &&
    !hasVisibleNonWhitespaceText(doc, range, bounds, scrollEl)
  ) {
    return {
      ...empty,
      clearAnchor: anchorPageRemounted,
      clearFocus: focusPageRemounted,
    };
  }

  const rects = visibleSelectionRects(range, bounds);
  if (rects.length === 0) {
    return {
      ...empty,
      clearAnchor: anchorPageRemounted,
      clearFocus: focusPageRemounted,
    };
  }
  const top = Math.min(...rects.map((rect) => rect.top));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  const anchorLeft = Math.min(...rects.map((rect) => rect.left));

  const liveAnchor = resolveDocumentBoundary(
    scrollEl,
    sel.anchorNode,
    sel.anchorOffset,
    pageCount,
    "start",
  );
  const liveFocus = resolveDocumentBoundary(
    scrollEl,
    sel.focusNode,
    sel.focusOffset,
    pageCount,
    "end",
  );
  const liveOrder =
    liveAnchor.status === "exact" && liveFocus.status === "exact"
      ? liveAnchor.page !== liveFocus.page
        ? liveAnchor.page - liveFocus.page
        : liveAnchor.offset - liveFocus.offset
      : compareDomBoundaryOrder(
          sel.anchorNode,
          sel.anchorOffset,
          sel.focusNode,
          sel.focusOffset,
        );

  const useSavedAnchor =
    candidateAnchor !== null &&
    (liveFocus.status !== "exact" ||
      directionAgrees(candidateAnchor.boundary.page, liveFocus.page, "anchor", liveOrder));
  const useSavedFocus =
    candidateFocus !== null &&
    (liveAnchor.status !== "exact" ||
      directionAgrees(candidateFocus.boundary.page, liveAnchor.page, "focus", liveOrder));

  const anchor = useSavedAnchor ? candidateAnchor.boundary : liveAnchor;
  const focus = useSavedFocus ? candidateFocus.boundary : liveFocus;
  if (anchor.status === "exact") mountedPages.set(anchor.page, anchor.pageText);
  if (focus.status === "exact") mountedPages.set(focus.page, focus.pageText);

  return {
    snapshot: {
      anchor,
      focus,
      selectAll,
      mountedPages,
      placement: { bounds, selection: { top, bottom }, anchorLeft, release },
    },
    clearAnchor: anchorPageRemounted || (candidateAnchor !== null && !useSavedAnchor),
    clearFocus: focusPageRemounted || (candidateFocus !== null && !useSavedFocus),
    nextAnchor:
      !selectAll && !useSavedAnchor && liveAnchor.status === "exact" && anchorInside
        ? { boundary: liveAnchor, node: sel.anchorNode }
        : null,
    nextFocus:
      !selectAll && !useSavedFocus && liveFocus.status === "exact" && focusInside
        ? { boundary: liveFocus, node: sel.focusNode }
        : null,
  };
}
