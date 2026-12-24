import { collectComposerPromptInlineTokens } from "@t3tools/client-runtime/composer-editor/mentions";
import { appendInlineContextReference } from "@t3tools/client-runtime/composer-editor/inline-context-references";
import {
  isProviderSkillUserInvocable,
  resolveProviderSkillsForCwd,
} from "@t3tools/client-runtime/providerSkills";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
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
  type ServerProvider,
} from "@t3tools/contracts";
import { useSyncExternalStore } from "react";
import type { RouterHistory } from "@tanstack/react-router";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import { hasPendingKeys } from "../components/chat/pendingKeys";
import {
  composerDraftStorageMatches,
  composerTargetKey,
  resolveComposerDraftKey,
  useComposerDraftStore,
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
import { projectEnvironment } from "../state/projects";
import { readEnvironment } from "../state/environments";
import { environmentShell } from "../state/shell";
import { environmentCatalog } from "../connection/catalog";

interface Destination {
  ref: ScopedThreadRef;
  draftId: DraftId | null;
  identity: string;
  label: string;
}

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

export async function providerHasExactSkill(input: {
  readonly environmentId: ScopedThreadRef["environmentId"];
  readonly cwd: string | null;
  readonly providerStatus: ServerProvider | null;
  readonly skillName: string;
  readonly expectedFiles: Readonly<Record<string, string>>;
}): Promise<boolean> {
  const { environmentId, cwd, providerStatus, skillName, expectedFiles } = input;
  if (!providerStatus || !cwd) return false;
  const expectedEntry = expectedFiles["SKILL.md"];
  if (expectedEntry === undefined) return false;
  const matches = resolveProviderSkillsForCwd(providerStatus, cwd).filter(
    (skill) => skill.name === skillName,
  );
  if (matches.length !== 1) return false;
  const match = matches[0]!;
  if (!isProviderSkillUserInvocable(match) || !match.path || match.path.startsWith("acp://")) {
    return false;
  }
  const readExact = async (relativePath: string, expected: string): Promise<boolean> => {
    try {
      const result = await executeAtomQuery(
        appAtomRegistry,
        projectEnvironment.readFile({
          environmentId,
          input: { cwd, relativePath, allowMissing: true },
        }),
        { refresh: true, signal: AbortSignal.timeout(5_000) },
      );
      return (
        result._tag === "Success" &&
        result.value.exists !== false &&
        !result.value.truncated &&
        result.value.contents === expected
      );
    } catch {
      return false;
    }
  };
  if (!(await readExact(match.path, expectedEntry))) return false;
  const slash = Math.max(match.path.lastIndexOf("/"), match.path.lastIndexOf("\\"));
  const sep = slash >= 0 ? match.path[slash]! : "/";
  const dir = slash >= 0 ? match.path.slice(0, slash) : "";
  const companions = Object.entries(expectedFiles).filter(([rel]) => rel !== "SKILL.md");
  const checks = await Promise.all(
    companions.map(([rel, expected]) => readExact(`${dir}${sep}${rel.replaceAll("/", sep)}`, expected)),
  );
  return checks.every(Boolean);
}

const LIBRARY_REPO = "https://github.com/sgttomas/chirality-library";

export function buildSkillReviewComment(offer: DraftOffer): ReviewCommentContext {
  const { skill, text } = offer;
  let filePath = "skill-message.md";
  let sectionId = "file:skill-message.md";
  let rangeLabel = "prepared message";
  let fenceLanguage = "markdown";
  let note = "";
  if (skill) {
    sectionId = `file:${skill.path}`;
    rangeLabel = skill.edited ? skill.source || "edited copy" : skill.source;
    const prefix = `skills/${skill.name}/`;
    if (skill.path === `${prefix}SKILL.md` || skill.path.endsWith("/SKILL.md")) {
      filePath = `${skill.name}.md`;
      fenceLanguage = "markdown";
    } else if (skill.path.startsWith(prefix)) {
      filePath = skill.path.slice("skills/".length);
      fenceLanguage = filePath.endsWith(".json")
        ? "json"
        : filePath.endsWith(".md")
          ? "markdown"
          : "text";
    } else {
      filePath = skill.path;
      fenceLanguage = filePath.endsWith(".md") ? "markdown" : "text";
    }
    if (skill.libraryName && skill.commit) {
      const edition = skill.edition?.startsWith("Library ")
        ? `Chirality ${skill.edition}`
        : (skill.edition ?? "Chirality Library");
      const folderUrl = `${LIBRARY_REPO}/tree/${skill.commit}/skills/${skill.libraryName}`;
      note = skill.edited
        ? `Skill chosen by the user (edited copy based on ${edition}).\nCompanion files: ${folderUrl}`
        : skill.path.endsWith("/SKILL.md")
          ? `Skill chosen by the user from ${edition} (unedited).\nCompanion files: ${folderUrl}`
          : `Skill companion chosen by the user from ${edition} (unedited).\nSkill folder: ${folderUrl}`;
    } else {
      note = `Skill chosen by the user from a local file (${skill.edited ? "edited copy" : "unedited"}; no companion files included).`;
    }
  }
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
    diff: text,
    fenceLanguage,
  };
}

export type AddOfferResult =
  | { readonly ok: true; readonly mode: "tag" | "quote" }
  | {
      readonly ok: false;
      readonly reason: "unavailable" | "quote-too-long" | "message-too-long";
      readonly length?: number;
      readonly limit?: number;
    };

function projectedMessageLength(
  target: ScopedThreadRef | DraftId,
  prompt: string,
  extraComment?: ReviewCommentContext,
): number {
  const draft = useComposerDraftStore.getState().getComposerDraft(target);
  const context = buildMessageContext({
    terminalContexts: draft?.terminalContexts ?? [],
    reviewComments: [
      ...(draft?.reviewComments ?? []),
      ...(extraComment ? [extraComment] : []),
    ],
    previewAnnotations: draft?.previewAnnotations ?? [],
    threadContexts: draft?.threadContexts ?? [],
    environmentContexts: draft?.environmentContexts ?? [],
    replyTo: draft?.replyTo ?? null,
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
  const totalLength = projectedMessageLength(target, nextPrompt, comment);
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

export async function addOfferToComposer(input: {
  readonly threadRef: ScopedThreadRef;
  readonly draftId: DraftId | null;
  readonly composer: { readonly current: ChatComposerHandle | null };
  readonly isReady: () => boolean;
  readonly stillValid: () => boolean;
  readonly providerStatus: ServerProvider | null;
  readonly gitCwd: string | null;
  readonly offer: DraftOffer;
}): Promise<AddOfferResult> {
  const { threadRef, draftId, composer, isReady, stillValid, providerStatus, gitCwd, offer } = input;
  const target = draftId ?? threadRef;
  const origin = readDestination(threadRef, draftId);
  if (!origin || !canJoinDraft(target, composer.current, isReady())) {
    return { ok: false, reason: "unavailable" };
  }
  const skill = offer.skill;
  const matchesProvider =
    skill !== undefined && !skill.edited && skill.files !== undefined
      ? await providerHasExactSkill({
          environmentId: threadRef.environmentId,
          cwd: gitCwd,
          providerStatus,
          skillName: skill.name,
          expectedFiles: skill.files,
        })
      : false;
  if (
    !stillValid() ||
    readDestination(threadRef, draftId)?.identity !== origin.identity ||
    !canJoinDraft(target, composer.current, isReady())
  ) {
    return { ok: false, reason: "unavailable" };
  }
  const livePrompt = composer.current!.readSnapshot().value;
  if (matchesProvider && skill) {
    const tag = `$${skill.name} `;
    const totalLength = projectedMessageLength(target, `${livePrompt} ${tag}`);
    if (totalLength > PROVIDER_SEND_TURN_MAX_INPUT_CHARS) {
      return {
        ok: false,
        reason: "message-too-long",
        length: totalLength,
        limit: PROVIDER_SEND_TURN_MAX_INPUT_CHARS,
      };
    }
    const inserted = composer.current!.insertTextAtEnd(tag, { ensureLeadingBoundary: true });
    return inserted ? { ok: true, mode: "tag" } : { ok: false, reason: "unavailable" };
  }
  return addQuoteToComposer(target, offer, livePrompt);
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
