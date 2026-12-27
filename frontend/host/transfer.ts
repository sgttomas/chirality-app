import { collectComposerPromptInlineTokens } from "@t3tools/client-runtime/composer-editor/mentions";
import { formatInlineContextReference } from "@t3tools/client-runtime/composer-editor/inline-context-references";
import { isClaudeUltrathinkPrompt } from "@t3tools/shared/model";
import {
  collectComposerContextReferences,
  isInsideMarkdownCode,
  projectComposerContextForProvider,
} from "@t3tools/shared/composerContextReferences";
import {
  FILE_COMMENT_SECTION_TITLE,
  resolveReviewCommentSectionTitle,
} from "@t3tools/shared/reviewCommentFormat";
import { COMPOSER_CONTEXT_MAX_RECORDS, COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS } from "@t3tools/contracts/composerContext";
import { PROVIDER_SEND_TURN_MAX_INPUT_CHARS } from "@t3tools/contracts/chatAttachment";
import { type ScopedThreadRef } from "@t3tools/contracts/environment";
import { mSource, msg } from "gt-react";
import { useSyncExternalStore } from "react";
import type { RouterHistory } from "@tanstack/react-router";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import {
  composerDraftHasNonPromptContent,
  useComposerDraftStore,
  type ComposerThreadDraftState,
  type DraftId,
} from "../composerDraftStore";
import { canJoinDraft } from "./draftEligibility";

export { canJoinDraft };
import {
  buildMessageContext,
  reviewCommentContextRecord,
  reviewCommentContextReference,
} from "../lib/composerContextRecords";
import type { ReviewCommentContext } from "../reviewCommentContext";
import type { AppRouter } from "../router";
import { buildThreadRouteParams } from "../threadRoutes";
import type { DraftOffer } from "./DraftAction";
import type { DeskRequest } from "./SkillDesk";

import { scopeProjectRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { useRightPanelStore } from "../rightPanelStore";
import { readProject, readThreadShell } from "../state/entities";
import { readEnvironment } from "../state/environments";
import { environmentShell } from "../state/shell";
import { environmentCatalog } from "../connection/catalog";

interface Destination {
  ref: ScopedThreadRef;
  draftId: DraftId | null;
  identity: string;
  label: string;
}

type ComposerSendContext = ReturnType<ChatComposerHandle["getSendContext"]>;

export function readDestination(ref: ScopedThreadRef, draftId: DraftId | null): Destination | null {
  const { environmentId, threadId } = ref;
  const environment = readEnvironment(environmentId);
  if (
    environment?.connection.phase !== "connected" ||
    appAtomRegistry.get(environmentShell.statusAtom(environmentId)) !== "live"
  )
    return null;
  const store = useComposerDraftStore.getState();
  const session = draftId === null ? null : store.getDraftSession(draftId);
  const thread = readThreadShell(ref);
  if (draftId !== null) {
    if (
      !session ||
      session.threadId !== threadId ||
      session.environmentId !== environmentId ||
      session.promotedTo ||
      store.getPromotedDraftRedirect(draftId) ||
      thread
    )
      return null;
  } else if (!thread || thread.archivedAt || thread.deletedAt || store.getDraftIdByRef(ref)) {
    return null;
  }
  const owner = session ?? thread;
  if (!owner) return null;
  const project = readProject(scopeProjectRef(environmentId, owner.projectId));
  if (!project) return null;
  return {
    ref,
    draftId,
    identity: JSON.stringify([
      environmentId,
      appAtomRegistry.get(environmentCatalog.sessionGenerationAtom(environmentId)),
      threadId,
      draftId,
      owner.createdAt,
      project.id,
      project.workspaceRoot,
      owner.branch,
      owner.worktreePath,
    ]),
    label: [environment.label, project.title, thread?.title || "New thread"].join(" / "),
  };
}

const LIBRARY_REPO = "https://github.com/sgttomas/chirality-library";

interface HostOffer extends DraftOffer {
  readonly quote?: Omit<ReviewCommentContext, "id" | "diff">;
}

function describeOfferComment(offer: DraftOffer) {
  const { skill } = offer;
  if (!skill) {
    return offer.brief
      ? {
          filePath: "skill-brief.md",
          sectionId: "file:skill-brief.md",
          rangeLabel: mSource(msg("prepared brief")),
          fenceLanguage: "markdown",
          note: "Prepared brief chosen by the user.",
        }
      : {
          filePath: "skill-message.md",
          sectionId: "file:skill-message.md",
          rangeLabel: mSource(msg("prepared message")),
          fenceLanguage: "markdown",
          note: "",
        };
  }
  const sectionId = `file:${skill.path}`;
  const rangeLabel = skill.edited ? skill.source || "edited copy" : skill.source;
  const filePath = skill.path.endsWith("/SKILL.md") ? `${skill.name}.md` : skill.path;
  const fenceLanguage = filePath.endsWith(".md") ? "markdown" : "text";
  let note: string;
  if (skill.libraryName && skill.commit) {
    const edition = skill.edition?.startsWith("Library ")
      ? `Chirality ${skill.edition}`
      : (skill.edition ?? "Chirality Library");
    const folderUrl = `${LIBRARY_REPO}/tree/${skill.commit}/skills/${skill.libraryName}`;
    const companions = `Companion files: beside an installed ${skill.libraryName} skill of ${edition}, or ${folderUrl}`;
    note = skill.edited
      ? `Skill chosen by the user (edited copy based on ${edition}).\n${companions}`
      : `Skill chosen by the user from ${edition} (unedited).\n${companions}`;
  } else {
    note = `Skill chosen by the user from a local file (${skill.edited ? "edited copy" : "unedited"}; no companion files included).`;
  }
  return { filePath, sectionId, rangeLabel, fenceLanguage, note };
}

export function buildSkillReviewComment(offer: DraftOffer): ReviewCommentContext {
  const { filePath, sectionId, rangeLabel, fenceLanguage, note } = describeOfferComment(offer);
  return {
    id: crypto.randomUUID(),
    sectionId,
    sectionTitle: resolveReviewCommentSectionTitle({
      sectionId,
      sectionTitle: FILE_COMMENT_SECTION_TITLE,
      text: note,
    }),
    filePath,
    startIndex: 0,
    endIndex: 0,
    rangeLabel,
    text: note,
    diff: offer.text,
    fenceLanguage,
  };
}

export function findOfferInDraft(
  draft: ComposerThreadDraftState | null | undefined,
  offer: HostOffer,
):
  | { readonly kind: "quote"; readonly comments: readonly ReviewCommentContext[] }
  | { readonly kind: "text" }
  | null {
  if (!draft) return null;
  const expected = offer.quote
    ? { sectionId: offer.quote.sectionId, note: offer.quote.text }
    : describeOfferComment(offer);
  const matching = draft.reviewComments.filter(
    (entry) =>
      entry.sectionId === expected.sectionId &&
      entry.diff === offer.text &&
      entry.text === expected.note,
  );
  if (matching.length > 0) return { kind: "quote", comments: matching };
  if (
    !offer.quote &&
    !offer.skill &&
    draft.prompt === offer.text &&
    !composerDraftHasNonPromptContent(draft) &&
    draft.nonPersistedImageIds.length === 0
  ) {
    return { kind: "text" };
  }
  return null;
}

export type AddOfferResult =
  | { readonly ok: true; readonly mode: "quote" | "text" }
  | {
      readonly ok: false;
      readonly reason:
        | "unavailable"
        | "quote-too-long"
        | "message-too-long"
        | "ambiguous"
        | "code-block";
      readonly length?: number;
      readonly limit?: number;
    };

function appendSkillReference(prompt: string, refText: string): string {
  return prompt.length > 0 ? `${prompt}\n${refText}` : refText;
}

function removeSkillReferencesFromPrompt(prompt: string, contextIds: ReadonlySet<string>): string {
  const occurrences = collectComposerContextReferences(prompt).filter((occ) =>
    contextIds.has(occ.contextId),
  );
  if (occurrences.length === 0) return prompt;
  let result = prompt;
  for (const occ of [...occurrences].reverse()) {
    let { start, end } = occ;
    if (start > 0 && result[start - 1] === "\n") {
      if (end === result.length || result[end] === "\n") start -= 1;
      else if (result[end] === " ") end += 1;
    } else if (start === 0) {
      if (result[end] === "\n" || result[end] === " ") end += 1;
    } else if (result[end] === " " && (result[start - 1] === " " || result[start - 1] === "\n")) {
      end += 1;
    } else if (result[start - 1] === " " && (end === result.length || result[end] === "\n")) {
      start -= 1;
    }
    result = `${result.slice(0, start)}${result.slice(end)}`;
  }
  return result;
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

function projectMessage(
  target: ScopedThreadRef | DraftId,
  prompt: string,
  extraComment?: ReviewCommentContext,
  sendContext?: ComposerSendContext,
): string | null {
  const draft = useComposerDraftStore.getState().getComposerDraft(target);
  const attachments = [
    ...(sendContext?.images ?? draft?.images ?? []),
    ...(sendContext?.files ?? draft?.files ?? []),
  ].map((attachment) => ({ attachment, attachmentId: attachment.id }));
  const context = buildMessageContext({
    terminalContexts: sendContext?.terminalContexts ?? draft?.terminalContexts ?? [],
    reviewComments: [...(draft?.reviewComments ?? []), ...(extraComment ? [extraComment] : [])],
    previewAnnotations: sendContext?.previewAnnotations ?? draft?.previewAnnotations ?? [],
    threadContexts: sendContext?.threadContexts ?? draft?.threadContexts ?? [],
    environmentContexts: sendContext?.environmentContexts ?? draft?.environmentContexts ?? [],
    replyTo: draft?.replyTo ?? null,
    attachments,
  });
  if ((context?.records.length ?? 0) > COMPOSER_CONTEXT_MAX_RECORDS) return null;
  return projectComposerContextForProvider({
    text: prompt,
    records: context?.records ?? [],
  });
}

export function prepareQuote(
  target: ScopedThreadRef | DraftId,
  offer: HostOffer,
  livePrompt?: string,
  sendContext?: ComposerSendContext,
):
  | Extract<AddOfferResult, { ok: false }>
  | {
      ok: true;
      comment: ReviewCommentContext;
      nextPrompt: string;
    } {
  if (offer.text.length > COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS) {
    return {
      ok: false,
      reason: "quote-too-long",
      length: offer.text.length,
      limit: COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS,
    };
  }
  const comment = offer.quote
    ? { ...offer.quote, id: crypto.randomUUID(), diff: offer.text }
    : buildSkillReviewComment(offer);
  const record = reviewCommentContextRecord(comment);
  if (
    record.diff !== offer.text ||
    record.text !== comment.text ||
    record.filePath !== comment.filePath ||
    record.rangeLabel !== comment.rangeLabel
  ) {
    return {
      ok: false,
      reason: "quote-too-long",
      length: offer.text.length,
      limit: COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS,
    };
  }
  const store = useComposerDraftStore.getState();
  const draft = store.getComposerDraft(target);
  const prompt = draft?.prompt ?? livePrompt ?? "";
  const reference = reviewCommentContextReference(comment);
  const refText = formatInlineContextReference(reference);
  const nextPrompt = appendSkillReference(prompt, refText);
  const refStart = nextPrompt.length - refText.length;
  const projected = projectMessage(target, nextPrompt, comment, sendContext);
  if (projected === null) return { ok: false, reason: "message-too-long" };
  const expectedEntry = projectedReviewCommentEntry(reference, record);
  if (
    isInsideMarkdownCode(nextPrompt, refStart + 1) ||
    !expectedEntry ||
    !projected.includes(expectedEntry)
  ) {
    return { ok: false, reason: "code-block" };
  }
  if (projected.length > PROVIDER_SEND_TURN_MAX_INPUT_CHARS) {
    return {
      ok: false,
      reason: "message-too-long",
      length: projected.length,
      limit: PROVIDER_SEND_TURN_MAX_INPUT_CHARS,
    };
  }
  return { ok: true, comment, nextPrompt };
}

function addQuoteToComposer(
  target: ScopedThreadRef | DraftId,
  offer: HostOffer,
  livePrompt: string,
  sendContext: ComposerSendContext,
): AddOfferResult {
  const prepared = prepareQuote(target, offer, livePrompt, sendContext);
  if (!prepared.ok) return prepared;
  const { comment, nextPrompt } = prepared;
  const store = useComposerDraftStore.getState();
  store.addReviewComment(target, comment, { appendReference: false });
  store.setPrompt(target, nextPrompt);
  const added = useComposerDraftStore
    .getState()
    .getComposerDraft(target)
    ?.reviewComments.some((entry) => entry.id === comment.id);
  return added ? { ok: true, mode: "quote" } : { ok: false, reason: "unavailable" };
}

export function addOfferToComposer(input: {
  readonly threadRef: ScopedThreadRef;
  readonly draftId: DraftId | null;
  readonly composer: ChatComposerHandle | null;
  readonly ready: boolean;
  readonly offer: HostOffer;
  readonly expectedIdentity: string | null;
}): AddOfferResult {
  const { threadRef, draftId, composer, ready, offer, expectedIdentity } = input;
  const target = draftId ?? threadRef;
  const destination = readDestination(threadRef, draftId);
  if (
    !destination ||
    !expectedIdentity ||
    destination.identity !== expectedIdentity ||
    !canJoinDraft(target, composer, ready)
  ) {
    return { ok: false, reason: "unavailable" };
  }
  const store = useComposerDraftStore.getState();
  const draft = store.getComposerDraft(target);
  const existing = findOfferInDraft(draft, offer);
  if (existing !== null) {
    return { ok: true, mode: existing.kind };
  }
  const livePrompt = composer!.readSnapshot().value;
  const sendContext = composer!.getSendContext();
  const isEmpty =
    livePrompt === "" &&
    !draft?.prompt &&
    !draft?.nonPersistedImageIds.length &&
    !composerDraftHasNonPromptContent(draft);
  if (isEmpty && !offer.skill && !offer.quote) {
    const projected = projectMessage(target, offer.text, undefined, sendContext);
    if (projected === null) return { ok: false, reason: "message-too-long" };
    const totalLength = projected.length;
    if (totalLength > PROVIDER_SEND_TURN_MAX_INPUT_CHARS) {
      return {
        ok: false,
        reason: "message-too-long",
        length: totalLength,
        limit: PROVIDER_SEND_TURN_MAX_INPUT_CHARS,
      };
    }
    if (!ordinaryMessage(offer.text)) {
      return { ok: false, reason: "ambiguous" };
    }
    const inserted = composer!.insertTextAtEnd(offer.text);
    return inserted ? { ok: true, mode: "text" } : { ok: false, reason: "unavailable" };
  }
  return addQuoteToComposer(target, offer, livePrompt, sendContext);
}

export function removeOfferFromComposer(input: {
  readonly threadRef: ScopedThreadRef;
  readonly draftId: DraftId | null;
  readonly composer: ChatComposerHandle | null;
  readonly ready: boolean;
  readonly offer: HostOffer;
  readonly expectedIdentity: string | null;
}): { readonly ok: boolean } {
  const { threadRef, draftId, composer, ready, offer, expectedIdentity } = input;
  const target = draftId ?? threadRef;
  const destination = readDestination(threadRef, draftId);
  if (
    !destination ||
    !expectedIdentity ||
    destination.identity !== expectedIdentity ||
    !canJoinDraft(target, composer, ready)
  ) {
    return { ok: false };
  }
  const store = useComposerDraftStore.getState();
  const draft = store.getComposerDraft(target);
  const match = findOfferInDraft(draft, offer);
  if (match === null) return { ok: false };
  if (match.kind === "quote") {
    const contextIds = new Set(
      match.comments.map((entry) => reviewCommentContextReference(entry).contextId),
    );
    const cleanedPrompt = removeSkillReferencesFromPrompt(draft?.prompt ?? "", contextIds);
    store.setPrompt(target, cleanedPrompt);
    for (const entry of match.comments) {
      store.removeReviewComment(target, entry.id);
    }
    const removedIds = new Set(match.comments.map((entry) => entry.id));
    const remaining = useComposerDraftStore
      .getState()
      .getComposerDraft(target)
      ?.reviewComments.some((entry) => removedIds.has(entry.id));
    return { ok: !remaining };
  }
  if (composer!.getSendContext()?.prompt !== offer.text) {
    return { ok: false };
  }
  store.setPrompt(target, "");
  return { ok: !useComposerDraftStore.getState().getComposerDraft(target)?.prompt };
}

// A request survives lazy loading, but is consumed only by its intended panel or page.
const pendingEntries = new Map<string | undefined, DeskRequest>();
const deskListeners = new Set<() => void>();
function subscribeDesk(notify: () => void) {
  deskListeners.add(notify);
  return () => {
    deskListeners.delete(notify);
  };
}

export function openDesk(ref: ScopedThreadRef | null, request: DeskRequest) {
  pendingEntries.set(ref ? scopedThreadKey(ref) : undefined, request);
  if (ref) useRightPanelStore.getState().open(ref, "skills");
  for (const notify of deskListeners) notify();
}

export function openSkillsPanelAtSearch(ref: ScopedThreadRef) {
  openDesk(ref, { kind: "search" });
}

export function useSkillEntry(threadKey?: string) {
  const request = useSyncExternalStore(subscribeDesk, () => pendingEntries.get(threadKey));
  const handled = () => {
    if (!request || pendingEntries.get(threadKey) !== request) return;
    pendingEntries.delete(threadKey);
    for (const notify of deskListeners) notify();
  };
  return { request, handled };
}

interface Visit {
  destination: Destination;
  workflow?: boolean;
  offer?: HostOffer;
}

// One visit in this window. History, URLs and persisted drafts never carry the offer.
// Leaving either page (including Back, redirect and replace) revokes it.
const visits = new WeakMap<RouterHistory, Visit>();
const listeners = new Set<() => void>();
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useVisit(history: RouterHistory) {
  return useSyncExternalStore(subscribe, () => currentVisit(history));
}

export function rememberVisit(
  history: RouterHistory,
  visit: Visit,
  withinWorkflow?: (search: string) => boolean,
) {
  visits.set(history, visit);
  for (const notify of listeners) notify();
  const entry = history.location.state.__TSR_key;
  const stop = history.subscribe(({ location }) => {
    if (location.state.__TSR_key === entry) return;
    if (location.pathname === "/workflows" && withinWorkflow?.(location.search)) return;
    stop();
    if (visits.get(history) === visit) discardVisit(history);
  });
}

export function currentVisit(history: RouterHistory) {
  return visits.get(history);
}

export function discardVisit(history: RouterHistory) {
  visits.delete(history);
  for (const notify of listeners) notify();
}

export function ordinaryMessage(text: string) {
  return (
    text.length <= PROVIDER_SEND_TURN_MAX_INPUT_CHARS &&
    text.trim() !== "" &&
    !/^\s*[!/]/.test(text) &&
    !/[\r\0\uFFFC]/.test(text) &&
    !isClaudeUltrathinkPrompt(text) &&
    collectComposerPromptInlineTokens(text + " ").length === 0
  );
}

export async function reviewInChat(router: AppRouter, visit: Visit, offer: HostOffer) {
  const { history } = router;
  if (currentVisit(history) !== visit || visit.offer !== undefined || router.state.isLoading)
    return;
  const { destination } = visit;
  const { draftId, ref } = destination;
  if (readDestination(ref, draftId)?.identity !== destination.identity) {
    discardVisit(history);
    return;
  }
  const stop = history.subscribe(({ action }) => {
    stop();
    if (action.type === "PUSH") rememberVisit(history, { destination, offer });
  });
  try {
    if (draftId !== null) {
      await router.navigate({ to: "/draft/$draftId", params: { draftId } });
    } else {
      await router.navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(ref),
      });
    }
  } finally {
    stop();
  }
}
