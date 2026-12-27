import { T, useGT } from "gt-react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { useLayoutEffect, useState, type RefObject } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import type { DraftId } from "../composerDraftStore";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import { rememberWorkflowOrigin } from "./skillEntry";
import { useThreadRouteTarget } from "../hooks/useThreadRouteTarget";
import {
  addOfferToComposer,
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
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    onError: () => key && fail({ key, message: gt`Could not copy the quote.` }),
  });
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
    if (!belongs || !key || history.location.state.__TSR_key !== key) return;
    const stop = history.subscribe(({ action, location }) => {
      stop();
      if (action.type !== "PUSH" || location.pathname !== "/workflows") return;
      const params = router.options.parseSearch(location.search);
      const origin = readDestination(thread, draftId);
      if (!origin) return;
      rememberWorkflowOrigin(history, origin);
      if (params.env !== thread.environmentId || !canJoinDraft(target, composer.current, ready))
        return;
      if (params.skills === true) {
        rememberVisit(history, { destination: origin });
      } else {
        // The list, run and editor are separate entries in a single visit.
        rememberVisit(history, { destination: origin, workflow: true }, (search) => {
          const next = router.options.parseSearch(search);
          return next.skills !== true && next.env === thread.environmentId;
        });
      }
    });
    return stop;
  }, [belongs, ready, key, history, router, thread, draftId, target, composer]);

  const visit = useVisit(history);
  if (!key || !belongs || !visit?.offer) return null;
  const { destination: origin, offer } = visit;
  const { text, brief, quote } = offer;
  const preview = quote ? quote.text + "\n\n" + text : text;
  const unavailable = quote
    ? gt`Draft unavailable or changed. Copy the quote instead.`
    : gt`Draft unavailable or changed. Copy the message from Skills.`;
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
      currentVisit(history) !== visit
    ) {
      fail({ key, message: unavailable });
      return;
    }
    const result = addOfferToComposer({
      threadRef: thread,
      draftId,
      composer: editor,
      ready,
      offer,
      expectedIdentity: origin.identity,
    });
    if (!result.ok) {
      fail({
        key,
        message:
          result.reason === "quote-too-long"
            ? gt`Too long to add to the message (${{ length: String(result.length ?? 0) }} characters; limit ${{ limit: String(result.limit ?? 0) }}). Copy it instead.`
            : result.reason === "message-too-long"
              ? gt`Adding this would exceed T3’s message limit. Copy it instead.`
              : result.reason === "code-block"
                ? quote
                  ? gt`Your message ends inside a code block. Close it, then add the quote.`
                  : brief
                    ? gt`Your message ends inside a code block. Close it, then add the brief.`
                    : gt`Your message ends inside a code block. Close it, then add the skill.`
                : unavailable,
      });
      return;
    }
    cancel();
  };
  return (
    <section
      aria-label={quote ? gt`Draft from Workflows` : gt`Draft from Skills`}
      className="rounded-lg border bg-background p-3 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <details className="min-w-36 max-h-44 flex-1 overflow-auto">
          <summary className="cursor-pointer wrap-anywhere">{now.label}</summary>
          <div className="text-xs text-muted-foreground wrap-anywhere">
            {thread.environmentId} / {draftId ?? thread.threadId}
          </div>
          <pre className="max-h-36 overflow-auto whitespace-pre-wrap wrap-anywhere select-text">
            {preview}
          </pre>
        </details>
        {quote && (
          <button
            type="button"
            className="cursor-pointer px-2"
            onClick={() => copyToClipboard(preview)}
          >
            {isCopied ? gt`Copied` : gt`Copy`}
          </button>
        )}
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
