import type { ScopedThreadRef, ServerProvider } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import type { DraftId } from "../composerDraftStore";
import { AddToMessage } from "./AddToMessage";
import { DraftContext, type DraftOffer } from "./DraftAction";
import { addOfferToComposer } from "./transfer";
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
  const { threadRef, draftId, composer, ready, providerStatus, gitCwd } = props;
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
      <DraftContext.Provider value={Action}>
        <WebSkillDesk panel />
      </DraftContext.Provider>
    </div>
  );
}