import { collectComposerPromptInlineTokens } from "@t3tools/client-runtime/composer-editor/mentions";
import { isClaudeUltrathinkPrompt } from "@t3tools/shared/model";
import { PROVIDER_SEND_TURN_MAX_INPUT_CHARS, type ScopedThreadRef } from "@t3tools/contracts";
import { useSyncExternalStore } from "react";
import type { RouterHistory } from "@tanstack/react-router";
import { useComposerDraftStore, type DraftId } from "../composerDraftStore";
import type { AppRouter } from "../router";
import { buildThreadRouteParams } from "../threadRoutes";

import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { appAtomRegistry } from "../rpc/atomRegistry";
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

interface Visit {
  destination: Destination;
  text?: string;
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

export async function reviewInChat(router: AppRouter, visit: Visit, text: string) {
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
    if (action.type === "PUSH") rememberVisit(history, { destination, text });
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
