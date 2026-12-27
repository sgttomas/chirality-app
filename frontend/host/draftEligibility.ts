import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import { hasPendingKeys } from "../components/chat/pendingKeys";
import {
  composerDraftStorageMatches,
  composerTargetKey,
  resolveComposerDraftKey,
  useComposerDraftStore,
  type DraftId,
} from "../composerDraftStore";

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
