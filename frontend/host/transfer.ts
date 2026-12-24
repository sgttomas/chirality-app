import { collectComposerPromptInlineTokens } from "@t3tools/client-runtime/composer-editor/mentions";
import { appendInlineContextReference } from "@t3tools/client-runtime/composer-editor/inline-context-references";
import { isClaudeUltrathinkPrompt } from "@t3tools/shared/model";
import { projectComposerContextForProvider } from "@t3tools/shared/composerContextReferences";
import {
  FILE_COMMENT_SECTION_TITLE,
  resolveReviewCommentSectionTitle,
} from "@t3tools/shared/reviewCommentFormat";
import {
  COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS,
  PROVIDER_SEND_TURN_MAX_INPUT_CHARS,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { mSource, msg } from "gt-react";
import { useSyncExternalStore } from "react";
import type { RouterHistory } from "@tanstack/react-router";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import { hasPendingKeys } from "../components/chat/pendingKeys";
import {
  composerDraftHasNonPromptContent,
  composerDraftStorageMatches,
  composerTargetKey,
  resolveComposerDraftKey,
  useComposerDraftStore,
  type ComposerThreadDraftState,
  type DraftId,
} from "../composerDraftStore";
import {
  buildMessageContext,
  reviewCommentContextRecord,
  reviewCommentContextReference,
} from "../lib/composerContextRecords";
import type { ReviewCommentContext } from "../reviewCommentContext";
import type { AppRouter } from "../router";
import { buildThreadRouteParams } from "../threadRoutes";
import type { DraftOffer, DraftSkillInfo } from "./DraftAction";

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

export function canJoinDraft(
  target: ScopedThreadRef | DraftId,
  composer: ChatComposerHandle | null,
  ready: boolean,
): boolean {
  if (!ready || composer === null) return false;
  const store = useComposerDraftStore.getState();
  const key = composerTargetKey(target);
  const draft = store.getComposerDraft(target);
  const context = composer.getSendContext();
  return (
    context !== undefined &&
    !context.answeringPendingUserInput &&
    context.shownPendingApprovalIds.length === 0 &&
    !hasPendingKeys(key) &&
    composer.getAttachmentTargetKey() === key &&
    !composer.hasPendingAttachments() &&
    !composer.isVoiceInputActive() &&
    resolveComposerDraftKey(store, target) === key &&
    !store.sendingDraftsByThreadKey[key] &&
    !store.backgroundSubmissionThreadKeys[key] &&
    !store.rewindingThreadKeys.has(key) &&
    !draft?.movedFromDraftKey &&
    composerDraftStorageMatches(key)
  );
}

const LIBRARY_REPO = "https://github.com/sgttomas/chirality-library";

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
  offer: DraftOffer,
): { readonly kind: "quote"; readonly commentId: string } | { readonly kind: "text" } | null {
  if (!draft) return null;
  const expected = describeOfferComment(offer);
  const matching = draft.reviewComments.find(
    (entry) =>
      entry.sectionId === expected.sectionId &&
      entry.diff === offer.text &&
      entry.text === expected.note,
  );
  if (matching) return { kind: "quote", commentId: matching.id };
  if (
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
      readonly reason: "unavailable" | "quote-too-long" | "message-too-long" | "ambiguous";
      readonly length?: number;
      readonly limit?: number;
    };

function projectedMessageLength(
  target: ScopedThreadRef | DraftId,
  prompt: string,
  extraComment?: ReviewCommentContext,
  sendContext?: ComposerSendContext,
): number {
  const draft = useComposerDraftStore.getState().getComposerDraft(target);
  const attachments = [
    ...(sendContext?.images ?? draft?.images ?? []),
    ...(sendContext?.files ?? draft?.files ?? []),
  ].map((attachment) => ({ attachment, attachmentId: attachment.id }));
  const context = buildMessageContext({
    terminalContexts: sendContext?.terminalContexts ?? draft?.terminalContexts ?? [],
    reviewComments: [
      ...(draft?.reviewComments ?? []),
      ...(extraComment ? [extraComment] : []),
    ],
    previewAnnotations: sendContext?.previewAnnotations ?? draft?.previewAnnotations ?? [],
    threadContexts: sendContext?.threadContexts ?? draft?.threadContexts ?? [],
    environmentContexts: sendContext?.environmentContexts ?? draft?.environmentContexts ?? [],
    replyTo: draft?.replyTo ?? null,
    attachments,
  });
  return projectComposerContextForProvider({
    text: prompt,
    records: context?.records ?? [],
  }).length;
}

export function addQuoteToComposer(
  target: ScopedThreadRef | DraftId,
  offer: DraftOffer,
  livePrompt?: string,
  sendContext?: ComposerSendContext,
): AddOfferResult {
  if (offer.text.length > COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS) {
    return {
      ok: false,
      reason: "quote-too-long",
      length: offer.text.length,
      limit: COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS,
    };
  }
  const comment = buildSkillReviewComment(offer);
  const record = reviewCommentContextRecord(comment);
  if (record.diff !== offer.text || record.text !== comment.text) {
    return {
      ok: false,
      reason: "quote-too-long",
      length: offer.text.length,
      limit: COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS,
    };
  }
  const store = useComposerDraftStore.getState();
  const prompt = livePrompt ?? store.getComposerDraft(target)?.prompt ?? "";
  const nextPrompt = appendInlineContextReference(prompt, reviewCommentContextReference(comment));
  const totalLength = projectedMessageLength(target, nextPrompt, comment, sendContext);
  if (totalLength > PROVIDER_SEND_TURN_MAX_INPUT_CHARS) {
    return {
      ok: false,
      reason: "message-too-long",
      length: totalLength,
      limit: PROVIDER_SEND_TURN_MAX_INPUT_CHARS,
    };
  }
  store.addReviewComment(target, comment);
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
  readonly offer: DraftOffer;
}): AddOfferResult {
  const { threadRef, draftId, composer, ready, offer } = input;
  const target = draftId ?? threadRef;
  if (!readDestination(threadRef, draftId) || !canJoinDraft(target, composer, ready)) {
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
  if (isEmpty && !offer.skill) {
    const totalLength = projectedMessageLength(target, offer.text, undefined, sendContext);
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
  readonly offer: DraftOffer;
}): { readonly ok: boolean } {
  const { threadRef, draftId, composer, ready, offer } = input;
  const target = draftId ?? threadRef;
  if (!readDestination(threadRef, draftId) || !canJoinDraft(target, composer, ready)) {
    return { ok: false };
  }
  const store = useComposerDraftStore.getState();
  const match = findOfferInDraft(store.getComposerDraft(target), offer);
  if (match === null) return { ok: false };
  if (match.kind === "quote") {
    store.removeReviewComment(target, match.commentId);
    const remaining = useComposerDraftStore
      .getState()
      .getComposerDraft(target)
      ?.reviewComments.some((entry) => entry.id === match.commentId);
    return { ok: !remaining };
  }
  if (composer!.getSendContext()?.prompt !== offer.text) {
    return { ok: false };
  }
  store.setPrompt(target, "");
  return { ok: !useComposerDraftStore.getState().getComposerDraft(target)?.prompt };
}

let nextSkillsSearchId = 0;
const pendingSkillsSearch = new Map<string, number>();
const skillsSearchListeners = new Set<() => void>();

export function openSkillsPanelAtSearch(ref: ScopedThreadRef) {
  const key = scopedThreadKey(ref);
  pendingSkillsSearch.set(key, ++nextSkillsSearchId);
  useRightPanelStore.getState().open(ref, "skills");
  for (const notify of skillsSearchListeners) notify();
}

export function consumeSkillsSearchSignal(threadKey: string, seen: number) {
  if (pendingSkillsSearch.get(threadKey) !== seen) return;
  pendingSkillsSearch.delete(threadKey);
  for (const notify of skillsSearchListeners) notify();
}

export function useSkillsSearchSignal(threadKey: string): number {
  return useSyncExternalStore(
    (notify) => {
      skillsSearchListeners.add(notify);
      return () => {
        skillsSearchListeners.delete(notify);
      };
    },
    () => pendingSkillsSearch.get(threadKey) ?? 0,
  );
}

interface Visit {
  destination: Destination;
  text?: string;
  skill?: DraftSkillInfo;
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

export function rememberVisit(history: RouterHistory, visit: Visit) {
  visits.set(history, visit);
  for (const notify of listeners) notify();
  const entry = history.location.state.__TSR_key;
  const stop = history.subscribe(({ location }) => {
    if (location.state.__TSR_key === entry) return;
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

export async function reviewInChat(
  router: AppRouter,
  visit: Visit,
  text: string,
  skill?: DraftSkillInfo,
) {
  const { history } = router;
  if (currentVisit(history) !== visit || visit.text !== undefined || router.state.isLoading) return;
  const { destination } = visit;
  const { draftId, ref } = destination;
  if (readDestination(ref, draftId)?.identity !== destination.identity) {
    discardVisit(history);
    return;
  }
  const stop = history.subscribe(({ action }) => {
    stop();
    if (action.type === "PUSH")
      rememberVisit(history, skill ? { destination, text, skill } : { destination, text });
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
