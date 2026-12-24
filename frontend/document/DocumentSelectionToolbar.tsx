import { useGT } from "gt-react";
import {
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { BackgroundThreadContext, HiddenThreadContext } from "~/components/chat/backgroundThread";
import { usePortalContainer } from "~/components/ui/portal-container";
import { observeResize } from "~/lib/observeResize";
import { useOwnerWindow } from "~/lib/ownerWindow";
import {
  isSelectionRectVisible,
  observeSelectionActions,
  resolveSelectionToolbarMaxWidth,
  resolveSelectionToolbarPosition,
  type SelectionPoint,
} from "~/lib/selectionActions";
import { AddToMessage } from "./AddToMessage";
import {
  assemblePassage,
  collectMountedPageTexts,
  resolveDocumentBoundary,
  type ResolvedBoundary,
} from "./documentPassage";
import { addDocumentQuote, useDocumentQuoteTarget } from "./documentQuote";

export interface DocumentTextSource {
  readonly instance: object;
  readonly pageCount: number;
  readonly laidOut: boolean;
  readonly layoutKey: string | number;
  readonly readPage: (index: number, signal: AbortSignal) => Promise<string>;
}

type RectBox = { left: number; top: number; right: number; bottom: number };

interface SelectionSnapshot {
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

function visibleSelectionRects(range: Range, bounds: RectBox): RectBox[] {
  const rects: RectBox[] = [];
  for (const rect of Array.from(range.getClientRects())) {
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (isSelectionRectVisible(rect, [bounds])) {
      rects.push({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
    }
  }
  return rects;
}

function hasVisibleNonWhitespaceText(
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

function isSelectAllRange(range: Range, rootEl: HTMLElement, scrollEl: HTMLElement): boolean {
  const matchesContainer = (el: HTMLElement) =>
    range.startContainer === el &&
    range.endContainer === el &&
    range.startOffset === 0 &&
    range.endOffset >= el.childNodes.length &&
    el.childNodes.length > 0;
  return matchesContainer(rootEl) || matchesContainer(scrollEl);
}

export function DocumentSelectionToolbar(props: {
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly scrollRef?: RefObject<HTMLElement | null>;
  readonly scrollSelector?: string;
  readonly source: DocumentTextSource | null;
}) {
  const gt = useGT();
  const target = useDocumentQuoteTarget();
  const hiddenThread = use(HiddenThreadContext);
  const backgroundThread = use(BackgroundThreadContext);
  const portalContainer = usePortalContainer();
  const view = useOwnerWindow();

  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);
  const [snapshot, setSnapshot] = useState<SelectionSnapshot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<ReturnType<typeof observeSelectionActions> | null>(null);
  const generationRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef(false);
  const dragAnchorRef = useRef<{ boundary: ResolvedBoundary; anchorNode: Node } | null>(null);

  const { rootRef, scrollRef, scrollSelector, source } = props;
  const resetKey = target?.resetKey ?? "";
  const disabled = !target || !target.active || !target.filePath || hiddenThread || !source;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Resolve the viewer's actual scroll region after commit once parent refs are attached.
  useEffect(() => {
    const next =
      scrollRef?.current ??
      (scrollSelector ? rootRef.current?.querySelector<HTMLElement>(scrollSelector) : null) ??
      rootRef.current;
    setScrollEl((current) => (current === next ? current : next));
  });

  const clearTimer = () => {
    if (confirmTimerRef.current !== null) {
      clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const dismiss = useEffectEvent((restoreFocus = false) => {
    const hadFocus = toolbarRef.current?.contains(view.document.activeElement) ?? false;
    clearTimer();
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    actionsRef.current?.cancel();
    setSnapshot(null);
    setNotice(null);
    if (restoreFocus && hadFocus) scrollEl?.focus({ preventScroll: true });
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Drop stale toolbars, notices, drag anchors and in-flight reads on file, view, zoom or visibility changes.
  useEffect(() => {
    generationRef.current += 1;
    clearTimer();
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    draggingRef.current = false;
    dragAnchorRef.current = null;
    setSnapshot(null);
    setNotice(null);
  }, [disabled, resetKey, source?.instance, source?.layoutKey, scrollEl]);

  const placeToolbar = useEffectEvent(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar || !snapshot || !scrollEl) return;
    const bounds = scrollEl.getBoundingClientRect();
    const viewport = { width: view.innerWidth, height: view.innerHeight };
    toolbar.style.maxWidth = `${resolveSelectionToolbarMaxWidth({ bounds, viewport })}px`;
    const position = resolveSelectionToolbarPosition({
      bounds,
      selection: snapshot.placement.selection,
      anchorLeft: snapshot.placement.anchorLeft,
      release: snapshot.placement.release,
      size: { width: toolbar.offsetWidth, height: toolbar.offsetHeight },
      viewport,
    });
    const dialogPopup = scrollEl.closest<HTMLElement>('[data-slot="dialog-popup"]');
    if (dialogPopup) {
      const popupRect = dialogPopup.getBoundingClientRect();
      toolbar.style.left = `${position.x - popupRect.left - dialogPopup.clientLeft}px`;
      toolbar.style.top = `${position.y - popupRect.top - dialogPopup.clientTop}px`;
    } else {
      toolbar.style.left = `${position.x}px`;
      toolbar.style.top = `${position.y}px`;
    }
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Position the floating toolbar strictly inside the scroll region after layout and notice changes.
  useLayoutEffect(() => {
    if (snapshot) placeToolbar();
  }, [snapshot, notice]);

  const capture = useEffectEvent((release: SelectionPoint | null) => {
    const rootEl = rootRef.current;
    if (disabled || !source || !rootEl || !scrollEl) {
      setSnapshot(null);
      return;
    }
    const sel = view.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.anchorNode || !sel.focusNode) {
      setSnapshot(null);
      setNotice(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const selectAll = isSelectAllRange(range, rootEl, scrollEl);
    const frozen =
      dragAnchorRef.current && !dragAnchorRef.current.anchorNode.isConnected
        ? dragAnchorRef.current
        : null;
    if (!selectAll && !frozen) {
      if (sel.isCollapsed || !scrollEl.contains(sel.focusNode) || !scrollEl.contains(sel.anchorNode)) {
        setSnapshot(null);
        setNotice(null);
        return;
      }
    } else if (!selectAll && frozen && !scrollEl.contains(sel.focusNode)) {
      setSnapshot(null);
      setNotice(null);
      return;
    }

    const bounds = scrollEl.getBoundingClientRect();
    const mountedPages = collectMountedPageTexts(scrollEl);
    if (selectAll) {
      const anyMountedText = Array.from(mountedPages.values()).some((text) => text.trim().length > 0);
      if (!anyMountedText && mountedPages.size >= source.pageCount) {
        setSnapshot(null);
        setNotice(null);
        return;
      }
      if (!anyMountedText && !hasVisibleNonWhitespaceText(view.document, range, bounds, scrollEl)) {
        // Wait if mounted pages are still loading; otherwise scanned/textless pages show no action.
        const loading = Array.from(
          scrollEl.querySelectorAll<HTMLElement>("[data-document-text-layer]"),
        ).some((layer) => layer.dataset.documentTextReady !== "true");
        if (!loading) {
          setSnapshot(null);
          setNotice(null);
          return;
        }
      }
    } else if (!frozen && !hasVisibleNonWhitespaceText(view.document, range, bounds, scrollEl)) {
      setSnapshot(null);
      setNotice(null);
      return;
    }

    const rects = visibleSelectionRects(range, bounds);
    if (rects.length === 0) {
      setSnapshot(null);
      setNotice(null);
      return;
    }
    const top = Math.min(...rects.map((rect) => rect.top));
    const bottom = Math.max(...rects.map((rect) => rect.bottom));
    const anchorLeft = Math.min(...rects.map((rect) => rect.left));
    const anchor: ResolvedBoundary = frozen
      ? frozen.boundary
      : resolveDocumentBoundary(scrollEl, sel.anchorNode, sel.anchorOffset, source.pageCount, "start");
    const focus: ResolvedBoundary = resolveDocumentBoundary(
      scrollEl,
      sel.focusNode,
      sel.focusOffset,
      source.pageCount,
      "end",
    );
    if (anchor.status === "exact") mountedPages.set(anchor.page, anchor.pageText);
    if (focus.status === "exact") mountedPages.set(focus.page, focus.pageText);
    clearTimer();
    setNotice(null);
    setSnapshot({
      anchor,
      focus,
      selectAll,
      mountedPages,
      placement: { bounds, selection: { top, bottom }, anchorLeft, release },
    });
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Observe pointer drags, virtualized anchors, resizes and selection changes on the viewer DOM.
  useEffect(() => {
    if (disabled || !scrollEl || !source) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      const el = event.target as Element | null;
      if (toolbarRef.current?.contains(el)) return;
      draggingRef.current = true;
      dragAnchorRef.current = null;
    };
    const onDragEnd = () => {
      draggingRef.current = false;
    };
    const onSelectionChange = () => {
      if (toolbarRef.current?.contains(view.document.activeElement)) return;
      if (draggingRef.current) {
        const sel = view.getSelection();
        if (
          sel?.anchorNode &&
          scrollEl.contains(sel.anchorNode) &&
          !(dragAnchorRef.current && !dragAnchorRef.current.anchorNode.isConnected)
        ) {
          const boundary = resolveDocumentBoundary(
            scrollEl,
            sel.anchorNode,
            sel.anchorOffset,
            source.pageCount,
            "start",
          );
          if (boundary.status === "exact") {
            dragAnchorRef.current = { boundary, anchorNode: sel.anchorNode };
          }
        }
      }
      actions.selectionChanged();
    };
    const actions = observeSelectionActions({
      element: scrollEl,
      getActionElement: () => toolbarRef.current,
      restoreAfterScroll: true,
      immediateMultiClick: true,
      onSelection: capture,
      onDismiss: () => {
        clearTimer();
        setSnapshot(null);
        setNotice(null);
      },
    });
    actionsRef.current = actions;
    let lastWidth = scrollEl.clientWidth;
    let lastHeight = scrollEl.clientHeight;
    // Ignore ResizeObserver's initial delivery when the scroll region has not actually changed size.
    const stopResize = observeResize(scrollEl, () => {
      const nextWidth = scrollEl.clientWidth;
      const nextHeight = scrollEl.clientHeight;
      if (nextWidth === lastWidth && nextHeight === lastHeight) return;
      lastWidth = nextWidth;
      lastHeight = nextHeight;
      dismiss(false);
    });
    scrollEl.addEventListener("pointerdown", onPointerDown, true);
    view.addEventListener("pointerup", onDragEnd);
    view.addEventListener("mouseup", onDragEnd);
    view.addEventListener("pointercancel", onDragEnd);
    view.document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      stopResize();
      scrollEl.removeEventListener("pointerdown", onPointerDown, true);
      view.removeEventListener("pointerup", onDragEnd);
      view.removeEventListener("mouseup", onDragEnd);
      view.removeEventListener("pointercancel", onDragEnd);
      view.document.removeEventListener("selectionchange", onSelectionChange);
      actions.dispose();
      actionsRef.current = null;
    };
  }, [disabled, scrollEl, source, view]);

  const handleGlobalKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const toolbar = toolbarRef.current;
    if (!toolbar || backgroundThread || hiddenThread || event.isComposing || event.defaultPrevented) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismiss(true);
      return;
    }
    if (
      event.key === "Tab" &&
      !event.shiftKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !toolbar.contains(event.target as Node)
    ) {
      const button = toolbar.querySelector<HTMLButtonElement>("button:enabled");
      if (button) {
        event.preventDefault();
        button.focus();
      }
    }
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Route Tab and Escape to the visible selection toolbar in the foreground thread only.
  useEffect(() => {
    if (!snapshot || hiddenThread || backgroundThread) return;
    view.document.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => view.document.removeEventListener("keydown", handleGlobalKeyDown, true);
  }, [snapshot, hiddenThread, backgroundThread, view]);

  if (!snapshot || disabled || !target || !source || !scrollEl) return null;

  const refuse = (message: string) => {
    setNotice(message);
    return false;
  };

  const handleAdd = async (): Promise<boolean> => {
    const generation = generationRef.current;
    const isStale = () => generation !== generationRef.current;
    let start: { page: number; offset: number };
    let end: { page: number; offset: number };
    if (snapshot.selectAll) {
      if (!source.laidOut) {
        return refuse(gt`The document is still loading. Try again once all pages are ready.`);
      }
      start = { page: 0, offset: 0 };
      end = { page: source.pageCount - 1, offset: Number.MAX_SAFE_INTEGER };
    } else {
      if (snapshot.anchor.status === "loading" || snapshot.focus.status === "loading") {
        return refuse(gt`This page is still loading. Try again once its text appears.`);
      }
      if (snapshot.anchor.status !== "exact" || snapshot.focus.status !== "exact") {
        return refuse(gt`Could not determine where this selection starts and ends. Select the passage again.`);
      }
      start = { page: snapshot.anchor.page, offset: snapshot.anchor.offset };
      end = { page: snapshot.focus.page, offset: snapshot.focus.offset };
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    const passage = await assemblePassage({
      start,
      end,
      mountedPages: snapshot.mountedPages,
      readPage: source.readPage,
      signal: controller.signal,
    });
    if (activeAbortRef.current === controller) activeAbortRef.current = null;
    if (isStale()) return false;
    if (!passage.ok) {
      return refuse(
        passage.reason === "empty"
          ? gt`This selection has no text to add.`
          : gt`Part of this passage could not be read. Nothing was added.`,
      );
    }

    const result = addDocumentQuote({
      target: target.target,
      filePath: target.filePath,
      attached: target.attached,
      rangeLabel: passage.rangeLabel,
      text: passage.text,
    });
    if (!result.ok) {
      switch (result.reason) {
        case "quote-too-long":
          return refuse(gt`This passage is too long to add to a message. Select less text.`);
        case "message-too-long":
          return refuse(gt`This passage does not fit in the message. Nothing was added.`);
        case "code-block":
          return refuse(gt`Close the code block in the message before adding a passage.`);
        case "empty":
          return refuse(gt`This selection has no text to add.`);
        case "unavailable":
          return refuse(gt`Could not add this passage to the message right now.`);
      }
    }
    setNotice(null);
    clearTimer();
    confirmTimerRef.current = setTimeout(() => {
      if (!isStale()) dismiss(true);
    }, 2_100);
    return true;
  };

  const dialogPopup = scrollEl.closest<HTMLElement>('[data-slot="dialog-popup"]');
  const container = dialogPopup ?? portalContainer ?? view.document.body;
  return createPortal(
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label={gt`Selection actions`}
      data-document-selection-toolbar=""
      className={
        dialogPopup
          ? "absolute z-[60] flex flex-col gap-1 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
          : "fixed z-50 flex flex-col gap-1 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
      }
      onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          dismiss(true);
        }
      }}
    >
      <AddToMessage label={gt`Add to message`} onAdd={handleAdd} />
      {notice ? (
        <p role="alert" className="w-full max-w-64 px-2 pb-1 text-xs text-destructive">
          {notice}
        </p>
      ) : null}
    </div>,
    container,
  );
}
