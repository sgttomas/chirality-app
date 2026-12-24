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
import { toastManager } from "~/components/ui/toast";
import {
  composerDraftHasUserContent,
  resolveComposerDraftKey,
  useComposerDraftStore,
} from "~/composerDraftStore";
import { observeResize } from "~/lib/observeResize";
import { useOwnerWindow } from "~/lib/ownerWindow";
import {
  observeSelectionActions,
  resolveSelectionToolbarMaxWidth,
  resolveSelectionToolbarPosition,
  type SelectionPoint,
} from "~/lib/selectionActions";
import { AddToMessage } from "./AddToMessage";
import { assemblePassage, resolveDocumentBoundary } from "./documentPassage";
import { addDocumentQuote, canJoinDocumentDraft, useDocumentQuoteTarget } from "./documentQuote";
import {
  captureDocumentSelection,
  type DocumentTextSource,
  type SavedEndpoint,
  type SelectionSnapshot,
} from "./documentSelectionState";

export type { DocumentTextSource } from "./documentSelectionState";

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
  const sourceRef = useRef(props.source);
  const targetRef = useRef(target);
  const generationRef = useRef(0);
  const readTokenRef = useRef(0);
  const readyInterruptRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recaptureFrameRef = useRef<number | null>(null);
  const toolbarOpenRef = useRef(false);
  const draggingRef = useRef(false);
  const recaptureOnReleaseRef = useRef(false);
  const dragAnchorRef = useRef<SavedEndpoint | null>(null);
  const savedFocusRef = useRef<SavedEndpoint | null>(null);

  const { rootRef, scrollRef, scrollSelector, source } = props;
  sourceRef.current = source;
  targetRef.current = target;
  const resetKey = target?.resetKey ?? "";
  const disabled = !target || !target.active || !target.filePath || hiddenThread || !source;
  const targetReady = target?.ready;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Resolve the viewer's actual scroll region after commit once parent refs are attached.
  useEffect(() => {
    const next =
      scrollRef?.current ??
      (scrollSelector ? rootRef.current?.querySelector<HTMLElement>(scrollSelector) : null) ??
      rootRef.current;
    setScrollEl((current) => (current === next ? current : next));
  });

  // Track transient composer unavailability (send, question, approval, queued edit) during async reads.
  useEffect(() => {
    if (targetReady === false) readyInterruptRef.current += 1;
  }, [targetReady]);

  const clearTimer = () => {
    if (confirmTimerRef.current !== null) {
      clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const cancelRecapture = () => {
    if (recaptureFrameRef.current !== null) {
      view.cancelAnimationFrame(recaptureFrameRef.current);
      recaptureFrameRef.current = null;
    }
  };

  const clearToolbar = () => {
    toolbarOpenRef.current = false;
    setSnapshot(null);
    setNotice(null);
  };

  const dismiss = useEffectEvent((restoreFocus = false) => {
    const hadFocus = toolbarRef.current?.contains(view.document.activeElement) ?? false;
    clearTimer();
    cancelRecapture();
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    actionsRef.current?.cancel();
    clearToolbar();
    if (restoreFocus && hadFocus) scrollEl?.focus({ preventScroll: true });
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Drop stale toolbars, notices, drag anchors and in-flight reads on file, view or unmount changes.
  useEffect(() => {
    generationRef.current += 1;
    clearTimer();
    cancelRecapture();
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    draggingRef.current = false;
    recaptureOnReleaseRef.current = false;
    dragAnchorRef.current = null;
    savedFocusRef.current = null;
    clearToolbar();
    return () => {
      generationRef.current += 1;
      clearTimer();
      cancelRecapture();
      activeAbortRef.current?.abort();
      activeAbortRef.current = null;
      toolbarOpenRef.current = false;
    };
  }, [disabled, resetKey, source?.instance, scrollEl]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Clear stale geometry on zoom without breaking an active held pointer drag.
  useEffect(() => {
    generationRef.current += 1;
    clearTimer();
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    dragAnchorRef.current = null;
    savedFocusRef.current = null;
    clearToolbar();
    if (draggingRef.current) {
      recaptureOnReleaseRef.current = true;
    }
  }, [source?.layoutKey]);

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
    const currentSource = sourceRef.current;
    if (disabled || !currentSource || !rootEl || !scrollEl) {
      clearToolbar();
      return;
    }
    const result = captureDocumentSelection({
      doc: view.document,
      sel: view.getSelection(),
      rootEl,
      scrollEl,
      pageCount: currentSource.pageCount,
      release,
      savedAnchor: dragAnchorRef.current,
      savedFocus: savedFocusRef.current,
    });
    if (result.clearAnchor) dragAnchorRef.current = null;
    if (result.clearFocus) savedFocusRef.current = null;
    if (result.nextAnchor) dragAnchorRef.current = result.nextAnchor;
    if (result.nextFocus) savedFocusRef.current = result.nextFocus;
    if (!result.snapshot) {
      clearToolbar();
      return;
    }
    clearTimer();
    toolbarOpenRef.current = true;
    setNotice(null);
    setSnapshot(result.snapshot);
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Observe pointer drags, virtualized anchors, resizes and selection changes on the viewer DOM.
  useEffect(() => {
    if (disabled || !scrollEl) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      const el = event.target as Element | null;
      if (toolbarRef.current?.contains(el)) return;
      cancelRecapture();
      draggingRef.current = true;
      recaptureOnReleaseRef.current = false;
      savedFocusRef.current = null;
      if (!event.shiftKey) dragAnchorRef.current = null;
    };
    const onDragRelease = (event: Event) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      if (!recaptureOnReleaseRef.current) return;
      recaptureOnReleaseRef.current = false;
      const point =
        event instanceof MouseEvent ? { x: event.clientX, y: event.clientY } : null;
      cancelRecapture();
      recaptureFrameRef.current = view.requestAnimationFrame(() => {
        recaptureFrameRef.current = null;
        capture(point);
      });
    };
    const onPointerCancel = () => {
      draggingRef.current = false;
      recaptureOnReleaseRef.current = false;
      cancelRecapture();
    };
    const onSelectionChange = () => {
      if (toolbarRef.current?.contains(view.document.activeElement)) return;
      const sel = view.getSelection();
      if (!draggingRef.current && (!sel || sel.rangeCount === 0 || sel.isCollapsed)) {
        dragAnchorRef.current = null;
        savedFocusRef.current = null;
      } else if (
        draggingRef.current &&
        sourceRef.current &&
        sel?.anchorNode &&
        scrollEl.contains(sel.anchorNode) &&
        !(dragAnchorRef.current && !dragAnchorRef.current.node.isConnected)
      ) {
        const boundary = resolveDocumentBoundary(
          scrollEl,
          sel.anchorNode,
          sel.anchorOffset,
          sourceRef.current.pageCount,
          "start",
        );
        if (boundary.status === "exact") {
          dragAnchorRef.current = { boundary, node: sel.anchorNode };
        }
      }
      actions.selectionChanged();
    };
    const onLayoutResize = () => {
      if (draggingRef.current) {
        dragAnchorRef.current = null;
        savedFocusRef.current = null;
        recaptureOnReleaseRef.current = true;
        clearTimer();
        clearToolbar();
        return;
      }
      dismiss(false);
    };
    const actions = observeSelectionActions({
      element: scrollEl,
      getActionElement: () => toolbarRef.current,
      restoreAfterScroll: true,
      immediateMultiClick: true,
      onSelection: capture,
      onDismiss: () => {
        clearTimer();
        clearToolbar();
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
      onLayoutResize();
    });
    scrollEl.addEventListener("pointerdown", onPointerDown, true);
    view.addEventListener("mouseup", onDragRelease);
    view.addEventListener("pointerup", onDragRelease);
    view.addEventListener("pointercancel", onPointerCancel);
    view.addEventListener("resize", onLayoutResize);
    view.document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      stopResize();
      cancelRecapture();
      scrollEl.removeEventListener("pointerdown", onPointerDown, true);
      view.removeEventListener("mouseup", onDragRelease);
      view.removeEventListener("pointerup", onDragRelease);
      view.removeEventListener("pointercancel", onPointerCancel);
      view.removeEventListener("resize", onLayoutResize);
      view.document.removeEventListener("selectionchange", onSelectionChange);
      actions.dispose();
      actionsRef.current = null;
    };
  }, [disabled, scrollEl, view]);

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
    if (toolbarOpenRef.current && toolbarRef.current) {
      setNotice(message);
    } else {
      toastManager.add({
        type: "warning",
        title: gt`Could not add passage`,
        description: message,
      });
    }
    return false;
  };

  const handleAdd = async (): Promise<boolean> => {
    const startTarget = targetRef.current;
    if (
      !startTarget ||
      !canJoinDocumentDraft({
        target: startTarget.target,
        composer: startTarget.composer?.current,
        ready: startTarget.ready,
      })
    ) {
      return refuse(gt`Could not add this passage to the message right now.`);
    }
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
        return refuse(
          gt`Could not determine where this selection starts and ends. Select the passage again.`,
        );
      }
      start = { page: snapshot.anchor.page, offset: snapshot.anchor.offset };
      end = { page: snapshot.focus.page, offset: snapshot.focus.offset };
    }

    const generation = generationRef.current;
    const readToken = ++readTokenRef.current;
    const beforeReadyInterrupt = readyInterruptRef.current;
    const initialStore = useComposerDraftStore.getState();
    const beforeKey = resolveComposerDraftKey(initialStore, startTarget.target);
    let sawContent = composerDraftHasUserContent(initialStore.getComposerDraft(startTarget.target));
    let draftInterrupted = beforeKey === null;
    const unsubscribe = useComposerDraftStore.subscribe((state) => {
      if (!beforeKey) {
        draftInterrupted = true;
        return;
      }
      const nextKey = resolveComposerDraftKey(state, startTarget.target);
      const nextHasContent = composerDraftHasUserContent(
        state.getComposerDraft(startTarget.target),
      );
      if (
        nextKey !== beforeKey ||
        state.sendingDraftsByThreadKey[beforeKey] ||
        state.backgroundSubmissionThreadKeys[beforeKey] ||
        state.rewindingThreadKeys.has(beforeKey) ||
        (sawContent && !nextHasContent)
      ) {
        draftInterrupted = true;
      }
      sawContent = sawContent || nextHasContent;
    });

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    let passage;
    try {
      passage = await assemblePassage({
        start,
        end,
        mountedPages: snapshot.mountedPages,
        readPage: source.readPage,
        signal: controller.signal,
      });
    } finally {
      unsubscribe();
    }
    if (activeAbortRef.current === controller) activeAbortRef.current = null;
    if (
      controller.signal.aborted ||
      generation !== generationRef.current ||
      readToken !== readTokenRef.current
    ) {
      return false;
    }

    const latestTarget = targetRef.current;
    if (
      !latestTarget ||
      draftInterrupted ||
      beforeReadyInterrupt !== readyInterruptRef.current ||
      !canJoinDocumentDraft({
        target: latestTarget.target,
        composer: latestTarget.composer?.current,
        ready: latestTarget.ready,
      })
    ) {
      return refuse(gt`The message changed while reading this passage. Nothing was added.`);
    }

    if (!passage.ok) {
      return refuse(
        passage.reason === "empty"
          ? gt`This selection has no text to add.`
          : gt`Part of this passage could not be read. Nothing was added.`,
      );
    }

    const result = addDocumentQuote({
      target: latestTarget.target,
      composer: latestTarget.composer?.current,
      ready: latestTarget.ready,
      filePath: latestTarget.filePath,
      attached: latestTarget.attached,
      rangeLabel: passage.rangeLabel,
      text: passage.text,
    });
    if (!result.ok) {
      switch (result.reason) {
        case "quote-too-long":
          return refuse(gt`This passage is too long to add to a message. Select less text.`);
        case "path-too-long":
          return refuse(gt`This file name is too long to add to a message. Nothing was added.`);
        case "too-many-contexts":
          return refuse(
            gt`This message already has the maximum number of items. Nothing was added.`,
          );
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
      if (generation === generationRef.current) dismiss(true);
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
