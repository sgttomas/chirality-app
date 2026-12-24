import {
  appendInlineContextReference,
  formatInlineContextReference,
} from "@t3tools/client-runtime/composer-editor/inline-context-references";
import {
  COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS,
  PROVIDER_SEND_TURN_MAX_INPUT_CHARS,
} from "@t3tools/contracts";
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
import { createContext, use, type ReactNode } from "react";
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

export interface DocumentTarget {
  readonly target: ComposerThreadTarget;
  readonly active: boolean;
  readonly filePath: string;
  readonly attached: boolean;
  readonly resetKey: string;
}

const DocumentQuoteContext = createContext<DocumentTarget | null>(null);

export const useDocumentQuoteTarget = () => use(DocumentQuoteContext);

export function DocumentQuoteTarget(props: {
  readonly target: ComposerThreadTarget;
  readonly active: boolean;
  readonly filePath: string;
  readonly attached: boolean;
  readonly resetKey: string;
  readonly children: ReactNode;
}) {
  const value: DocumentTarget = {
    target: props.target,
    active: props.active,
    filePath: props.filePath,
    attached: props.attached,
    resetKey: props.resetKey,
  };
  return <DocumentQuoteContext value={value}>{props.children}</DocumentQuoteContext>;
}

export type AddDocumentQuoteResult =
  | { readonly ok: true; readonly id: string }
  | {
      readonly ok: false;
      readonly reason: "empty" | "unavailable" | "quote-too-long" | "message-too-long" | "code-block";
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
}): AddDocumentQuoteResult {
  if (!input.filePath.trim() || !input.text.trim()) {
    return { ok: false, reason: "empty" };
  }
  if (input.text.length > COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS) {
    return { ok: false, reason: "quote-too-long" };
  }
  const comment = buildDocumentReviewComment(input);
  const record = reviewCommentContextRecord(comment);
  if (
    record.diff !== input.text ||
    record.filePath !== comment.filePath ||
    record.rangeLabel !== comment.rangeLabel
  ) {
    return { ok: false, reason: "quote-too-long" };
  }
  const store = useComposerDraftStore.getState();
  const threadKey = resolveComposerDraftKey(store, input.target);
  if (
    !threadKey ||
    store.sendingDraftsByThreadKey[threadKey] ||
    store.backgroundSubmissionThreadKeys[threadKey] ||
    store.rewindingThreadKeys.has(threadKey) ||
    !composerDraftStorageMatches(threadKey)
  ) {
    return { ok: false, reason: "unavailable" };
  }
  const draft = store.getComposerDraft(input.target);
  const prompt = draft?.prompt ?? "";
  const reference = reviewCommentContextReference(comment);
  const nextPrompt = appendInlineContextReference(prompt, reference);
  const occurrences = collectComposerContextReferences(nextPrompt).filter(
    (occurrence) => occurrence.contextId === reference.contextId,
  );
  const lastOccurrence = occurrences.at(-1);
  const attachments = [...(draft?.images ?? []), ...(draft?.files ?? [])].map((attachment) => ({
    attachment,
    attachmentId: attachment.id,
  }));
  const context = buildMessageContext({
    terminalContexts: draft?.terminalContexts ?? [],
    reviewComments: [...(draft?.reviewComments ?? []), comment],
    previewAnnotations: draft?.previewAnnotations ?? [],
    threadContexts: draft?.threadContexts ?? [],
    environmentContexts: draft?.environmentContexts ?? [],
    replyTo: draft?.replyTo ?? null,
    attachments,
  });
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
