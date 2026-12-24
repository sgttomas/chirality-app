import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef, ServerProvider } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import type { DraftId } from "../composerDraftStore";
import { useRightPanelStore } from "../rightPanelStore";
import { AddToMessage } from "./AddToMessage";
import { DraftContext, type DraftOffer } from "./DraftAction";
import {
  addOfferToComposer,
  consumeSkillsSearchSignal,
  readDestination,
  useSkillsSearchSignal,
} from "./transfer";
import { WebSkillDesk } from "./WebSkillDesk";

interface SkillPanelTarget {
  readonly threadRef: ScopedThreadRef;
  readonly draftId: DraftId | null;
  readonly composer: RefObject<ChatComposerHandle | null>;
  readonly ready: boolean;
  readonly providerStatus: ServerProvider | null;
  readonly gitCwd: string | null;
}

export default function SkillPanel(props: SkillPanelTarget) {
  const gt = useGT();
  const { threadRef, draftId, composer, ready, providerStatus, gitCwd } = props;
  const threadKey = scopedThreadKey(threadRef);
  const maximized = useRightPanelStore((state) => state.byThreadKey[threadKey]?.maximized === true);
  const searchSignal = useSkillsSearchSignal(threadKey);
  const destination = readDestination(threadRef, draftId)?.label ?? null;
  const targetRef = useRef(props);
  const mountedRef = useRef(true);
  const attemptRef = useRef(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keep latest conversation refs available to async provider checks without rebuilding DraftContext.
  useEffect(() => {
    targetRef.current = props;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Mark unmount so in-flight provider checks never mutate a draft after the panel closes.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      attemptRef.current += 1;
    };
  }, []);
  const targetKey = `${threadRef.environmentId}:${draftId ?? threadRef.threadId}`;
  const Action = useMemo(() => {
    function AddSkillAction(offer: DraftOffer) {
      const gt = useGT();
      const [notice, setNotice] = useState<string | null>(null);
      const offerKey = `${targetKey}:${offer.skill?.path ?? ""}:${offer.text}`;
      const [shownKey, setShownKey] = useState(offerKey);
      if (shownKey !== offerKey) {
        setShownKey(offerKey);
        setNotice(null);
      }
      const onAdd = async () => {
        const attempt = ++attemptRef.current;
        const current = targetRef.current;
        const result = await addOfferToComposer({
          threadRef: current.threadRef,
          draftId: current.draftId,
          composer: current.composer,
          isReady: () => targetRef.current.ready,
          stillValid: () => mountedRef.current && attemptRef.current === attempt,
          providerStatus: current.providerStatus,
          gitCwd: current.gitCwd,
          offer,
        });
        if (!mountedRef.current || attemptRef.current !== attempt) return false;
        if (!result.ok) {
          setNotice(
            result.reason === "quote-too-long"
              ? gt`Too long to add to the message (${{ length: String(result.length ?? 0) }} characters; limit ${{ limit: String(result.limit ?? 0) }}). Copy it instead.`
              : result.reason === "message-too-long"
                ? gt`Adding this would exceed T3’s message limit. Copy it instead.`
                : gt`Message unavailable or changed. Copy the text instead.`,
          );
          return false;
        }
        setNotice(null);
        return true;
      };
      return (
        <div className="ch-panel-offer">
          <AddToMessage
            label={gt`Add to message`}
            variant="default"
            title={readDestination(threadRef, draftId)?.label ?? undefined}
            className="ch-btn ch-primary"
            onAdd={onAdd}
          />
          {notice && <p role="alert">{notice}</p>}
        </div>
      );
    }
    return AddSkillAction;
  }, [targetKey]);
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {maximized && destination && (
        <div
          data-testid="skills-panel-destination"
          className="border-b border-border/70 bg-muted/40 px-3.5 py-1.5 text-xs text-muted-foreground"
        >
          <span className="font-medium text-foreground">{gt`Message: ${{ destination }}`}</span>
        </div>
      )}
      <DraftContext.Provider value={Action}>
        <WebSkillDesk
          panel
          searchSignal={searchSignal}
          onSearchHandled={() => consumeSkillsSearchSignal(threadKey, searchSignal)}
        />
      </DraftContext.Provider>
    </div>
  );
}
