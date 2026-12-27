import {
  appendInlineContextReference,
  formatInlineContextReference,
} from "@t3tools/client-runtime/composer-editor/inline-context-references";
import { COMPOSER_CONTEXT_MAX_RECORDS, COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS } from "@t3tools/contracts/composerContext";
import { PROVIDER_SEND_TURN_MAX_INPUT_CHARS } from "@t3tools/contracts/chatAttachment";
import {
  collectComposerContextReferences,
  isInsideMarkdownCode,
  projectComposerContextForProvider,
} from "@t3tools/shared/composerContextReferences";
import {
  clampReviewCommentSectionId,
  FILE_COMMENT_SECTION_TITLE,
  resolveReviewCommentSectionTitle,
} from "@t3tools/shared/reviewCommentFormat";
import { mSource, msg } from "gt-react";
import { createContext, use, type ReactNode, type RefObject } from "react";
import type { ChatComposerHandle } from "~/components/chat/ChatComposer";
import {
  composerDraftStorageMatches,
  resolveComposerDraftKey,
  useComposerDraftStore,
  type ComposerThreadTarget,
} from "~/composerDraftStore";
import {
  buildMessageContext,
  reviewCommentContextRecord,
  reviewCommentContextReference,
} from "~/lib/composerContextRecords";
import type { ReviewCommentContext } from "~/reviewCommentContext";
import { canJoinDraft } from "./draftEligibility";

export interface DocumentTarget {
  readonly target: ComposerThreadTarget;
  readonly active: boolean;
  readonly filePath: string;
  readonly attached: boolean;
  readonly resetKey: string;
  readonly composer?: RefObject<ChatComposerHandle | null> | undefined;
  readonly ready?: boolean | undefined;
}

const DocumentQuoteContext = createContext<DocumentTarget | null>(null);

export const useDocumentQuoteTarget = () => use(DocumentQuoteContext);

export function DocumentQuoteTarget(props: {
  readonly target: ComposerThreadTarget;
  readonly active: boolean;
  readonly filePath: string;
  readonly attached: boolean;
  readonly resetKey: string;
  readonly composer?: RefObject<ChatComposerHandle | null> | undefined;
  readonly ready?: boolean | undefined;
  readonly children: ReactNode;
}) {
  const value: DocumentTarget = {
    target: props.target,
    active: props.active,
    filePath: props.filePath,
    attached: props.attached,
    resetKey: props.resetKey,
    composer: props.composer,
    ready: props.ready,
  };
  return <DocumentQuoteContext value={value}>{props.children}</DocumentQuoteContext>;
}

/** Shares DEL-10-02's composer eligibility checks when a composer handle is supplied. */
export function canJoinDocumentDraft(input: {
  readonly target: ComposerThreadTarget;
  readonly composer?: ChatComposerHandle | null | undefined;
  readonly ready?: boolean | undefined;
}): boolean {
  if (input.composer !== undefined || input.ready !== undefined) {
    return canJoinDraft(input.target, input.composer ?? null, input.ready ?? false);
  }
  const store = useComposerDraftStore.getState();
  const threadKey = resolveComposerDraftKey(store, input.target);
  const draft = store.getComposerDraft(input.target);
  return (
    threadKey !== null &&
    !store.sendingDraftsByThreadKey[threadKey] &&
    !store.backgroundSubmissionThreadKeys[threadKey] &&
    !store.rewindingThreadKeys.has(threadKey) &&
    !draft?.movedFromDraftKey &&
    composerDraftStorageMatches(threadKey)
  );
}

export type AddDocumentQuoteResult =
  | { readonly ok: true; readonly id: string }
  | {
      readonly ok: false;
      readonly reason:
        | "empty"
        | "unavailable"
        | "quote-too-long"
        | "path-too-long"
        | "too-many-contexts"
        | "message-too-long"
        | "code-block";
    };

export function buildDocumentReviewComment(input: {
  readonly filePath: string;
  readonly attached: boolean;
  readonly rangeLabel: string;
  readonly text: string;
}): ReviewCommentContext {
  const sectionId = clampReviewCommentSectionId(`file:${input.filePath}`);
  return {
    id: crypto.randomUUID(),
    sectionId,
    sectionTitle: input.attached
      ? mSource(msg("Attached file"))
      : resolveReviewCommentSectionTitle({
          sectionId,
          sectionTitle: FILE_COMMENT_SECTION_TITLE,
          text: "",
        }),
    filePath: input.filePath,
    startIndex: 0,
    endIndex: 0,
    rangeLabel: input.rangeLabel,
    text: "",
    diff: input.text,
    fenceLanguage: "text",
  };
}

function projectedReviewCommentEntry(
  reference: ReturnType<typeof reviewCommentContextReference>,
  record: ReturnType<typeof reviewCommentContextRecord>,
): string {
  const standalone = projectComposerContextForProvider({
    text: formatInlineContextReference(reference),
    records: [record],
  });
  const start = standalone.indexOf("<context ");
  const end = standalone.lastIndexOf("\n</t3_context>");
  return start >= 0 && end > start ? standalone.slice(start, end) : "";
}

/** Validates T3's limits without mutating the draft, then adds one removable document quote. */
export function addDocumentQuote(input: {
  readonly target: ComposerThreadTarget;
  readonly filePath: string;
  readonly attached: boolean;
  readonly rangeLabel: string;
  readonly text: string;
  readonly composer?: ChatComposerHandle | null | undefined;
  readonly ready?: boolean | undefined;
}): AddDocumentQuoteResult {
  if (!input.filePath.trim() || !input.text.trim()) {
    return { ok: false, reason: "empty" };
  }
  if (input.text.length > COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS) {
    return { ok: false, reason: "quote-too-long" };
  }
  const comment = buildDocumentReviewComment(input);
  const record = reviewCommentContextRecord(comment);
  if (record.filePath !== comment.filePath) {
    return { ok: false, reason: "path-too-long" };
  }
  if (record.diff !== input.text || record.rangeLabel !== comment.rangeLabel) {
    return { ok: false, reason: "quote-too-long" };
  }
  if (!canJoinDocumentDraft(input)) {
    return { ok: false, reason: "unavailable" };
  }
  const store = useComposerDraftStore.getState();
  const draft = store.getComposerDraft(input.target);
  const sendContext = input.composer?.getSendContext();
  const prompt = draft?.prompt ?? input.composer?.readSnapshot().value ?? "";
  const reference = reviewCommentContextReference(comment);
  const nextPrompt = appendInlineContextReference(prompt, reference);
  const occurrences = collectComposerContextReferences(nextPrompt).filter(
    (occurrence) => occurrence.contextId === reference.contextId,
  );
  const lastOccurrence = occurrences.at(-1);
  const attachments = [
    ...(sendContext?.images ?? draft?.images ?? []),
    ...(sendContext?.files ?? draft?.files ?? []),
  ].map((attachment) => ({
    attachment,
    attachmentId: attachment.id,
  }));
  const context = buildMessageContext({
    terminalContexts: sendContext?.terminalContexts ?? draft?.terminalContexts ?? [],
    reviewComments: [...(draft?.reviewComments ?? []), comment],
    previewAnnotations: sendContext?.previewAnnotations ?? draft?.previewAnnotations ?? [],
    threadContexts: sendContext?.threadContexts ?? draft?.threadContexts ?? [],
    environmentContexts: sendContext?.environmentContexts ?? draft?.environmentContexts ?? [],
    replyTo: draft?.replyTo ?? null,
    attachments,
  });
  if ((context?.records.length ?? 0) > COMPOSER_CONTEXT_MAX_RECORDS) {
    return { ok: false, reason: "too-many-contexts" };
  }
  const projected = projectComposerContextForProvider({
    text: nextPrompt,
    records: context?.records ?? [],
  });
  const expectedEntry = projectedReviewCommentEntry(reference, record);
  if (
    !lastOccurrence ||
    isInsideMarkdownCode(nextPrompt, lastOccurrence.start + 1) ||
    !expectedEntry ||
    !projected.includes(expectedEntry)
  ) {
    return { ok: false, reason: "code-block" };
  }
  if (projected.length > PROVIDER_SEND_TURN_MAX_INPUT_CHARS) {
    return { ok: false, reason: "message-too-long" };
  }
  store.addReviewComment(input.target, comment, { insertAtCaret: false });
  const added = useComposerDraftStore
    .getState()
    .getComposerDraft(input.target)
    ?.reviewComments.some((entry) => entry.id === comment.id);
  return added ? { ok: true, id: comment.id } : { ok: false, reason: "unavailable" };
}
