import { T, useGT } from "gt-react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { useLayoutEffect, useState, type RefObject } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import {
  composerDraftHasNonPromptContent,
  useComposerDraftStore,
  type DraftId,
} from "../composerDraftStore";
import { useThreadRouteTarget } from "../hooks/useThreadRouteTarget";
import {
  addQuoteToComposer,
  canJoinDraft,
  currentVisit,
  useVisit,
  discardVisit,
  rememberVisit,
  readDestination,
} from "./transfer";

export function DraftReceiver({
  thread,
  draftId,
  composer,
  ready,
}: {
  thread: ScopedThreadRef;
  draftId: DraftId | null;
  composer: RefObject<ChatComposerHandle | null>;
  ready: boolean;
}) {
  const gt = useGT();
  const router = useRouter();
  const { history } = router;
  const key = useLocation({ select: (location) => location.state.__TSR_key });
  const [failure, fail] = useState<{ key: string; message: string }>();
  const target = draftId ?? thread;
  const route = useThreadRouteTarget();
  const belongs =
    route?.kind === "draft"
      ? route.draftId === draftId
      : route?.kind === "server" &&
        draftId === null &&
        route.threadRef.environmentId === thread.environmentId &&
        route.threadRef.threadId === thread.threadId;

  // Capture only a direct push from this mounted, ordinary composer. Back and saved links have no recipient.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the one navigation observed by this mounted composer
  useLayoutEffect(() => {
    if (!belongs || !ready || !key || history.location.state.__TSR_key !== key) return;
    const stop = history.subscribe(({ action, location }) => {
      stop();
      if (action.type !== "PUSH" || location.pathname !== "/workflows") return;
      const params = router.options.parseSearch(location.search);
      if (params.skills !== true || params.env !== thread.environmentId) return;
      const origin = readDestination(thread, draftId);
      if (origin && canJoinDraft(target, composer.current, ready))
        rememberVisit(history, { destination: origin });
    });
    return stop;
  }, [belongs, ready, key, history, router, thread, draftId, target, composer]);

  const visit = useVisit(history);
  if (!key || !belongs || !visit?.text) return null;
  const { destination: origin, text, skill } = visit;
  const now = readDestination(thread, draftId);
  if (now?.identity !== origin.identity) return null;
  const cancel = () => {
    discardVisit(history);
  };
  const insert = () => {
    const editor = composer.current;
    if (
      !ready ||
      !editor ||
      history.location.state.__TSR_key !== key ||
      router.state.isLoading ||
      currentVisit(history) !== visit ||
      readDestination(thread, draftId)?.identity !== origin.identity ||
      !canJoinDraft(target, editor, ready)
    ) {
      fail({ key, message: gt`Draft unavailable or changed. Copy the message from Skills.` });
      return;
    }
    const draft = useComposerDraftStore.getState().getComposerDraft(target);
    const isEmpty =
      editor.readSnapshot().value === "" &&
      !draft?.prompt &&
      !draft?.nonPersistedImageIds.length &&
      !composerDraftHasNonPromptContent(draft);
    if (isEmpty && !skill) {
      if (!editor.insertTextAtEnd(text)) {
        fail({ key, message: gt`Draft unavailable or changed. Copy the message from Skills.` });
        return;
      }
      cancel();
      return;
    }
    const result = addQuoteToComposer(
      target,
      skill ? { text, skill } : { text },
      editor.readSnapshot().value,
      editor.getSendContext(),
    );
    if (!result.ok) {
      fail({
        key,
        message:
          result.reason === "quote-too-long"
            ? gt`Too long to add to the message (${{ length: String(result.length ?? 0) }} characters; limit ${{ limit: String(result.limit ?? 0) }}). Copy it instead.`
            : result.reason === "message-too-long"
              ? gt`Adding this would exceed T3’s message limit. Copy it instead.`
              : gt`Draft unavailable or changed. Copy the message from Skills.`,
      });
      return;
    }
    cancel();
  };
  return (
    <section
      aria-label={gt`Draft from Skills`}
      className="rounded-lg border bg-background p-3 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <details className="min-w-36 max-h-44 flex-1 overflow-auto">
          <summary className="cursor-pointer wrap-anywhere">{now.label}</summary>
          <div className="text-xs text-muted-foreground wrap-anywhere">
            {thread.environmentId} / {draftId ?? thread.threadId}
          </div>
          <pre className="max-h-36 overflow-auto whitespace-pre-wrap wrap-anywhere select-text">
            {text}
          </pre>
        </details>
        <button type="button" className="cursor-pointer px-2" onClick={cancel}>
          <T>Cancel</T>
        </button>
        <button
          type="button"
          className="cursor-pointer rounded-md bg-primary px-3 py-1 text-primary-foreground disabled:opacity-50"
          disabled={!ready || failure?.key === key}
          onClick={insert}
        >
          <T>Insert in draft</T>
        </button>
      </div>
      {failure?.key === key && <p role="alert">{failure.message}</p>}
    </section>
  );
}
