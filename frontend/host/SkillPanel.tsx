import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { ChatComposerHandle } from "../components/chat/ChatComposer";
import { useComposerDraftStore, type DraftId } from "../composerDraftStore";
import { environmentCatalog } from "../connection/catalog";
import { useRightPanelStore } from "../rightPanelStore";
import { AddToMessage } from "./AddToMessage";
import { DraftContext, type DraftOffer } from "./DraftAction";
import {
  addOfferToComposer,
  consumeSkillsSearchSignal,
  findOfferInDraft,
  readDestination,
  removeOfferFromComposer,
  useSkillsSearchSignal,
} from "./transfer";
import { WebSkillDesk } from "./WebSkillDesk";

interface SkillPanelTarget {
  readonly threadRef: ScopedThreadRef;
  readonly draftId: DraftId | null;
  readonly composer: RefObject<ChatComposerHandle | null>;
  readonly ready: boolean;
}

export default function SkillPanel(props: SkillPanelTarget) {
  const gt = useGT();
  const { threadRef, draftId } = props;
  const { environmentId, threadId } = threadRef;
  const threadKey = scopedThreadKey(threadRef);
  useAtomValue(environmentCatalog.sessionGenerationAtom(environmentId));
  const maximized = useRightPanelStore((state) => state.byThreadKey[threadKey]?.maximized === true);
  const searchSignal = useSkillsSearchSignal(threadKey);
  const destination = readDestination(threadRef, draftId);
  const expectedIdentity = destination?.identity ?? null;
  const targetRef = useRef({ ...props, expectedIdentity });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keep latest composer, readiness and rendered session identity accessible inside the memoized DraftContext action.
  useLayoutEffect(() => {
    targetRef.current = { ...props, expectedIdentity };
  });
  const targetKey = `${environmentId}:${draftId ?? threadId}`;
  const Action = useMemo(() => {
    const stableRef = { environmentId, threadId } as ScopedThreadRef;
    const draftTarget = draftId ?? stableRef;
    function AddSkillAction(offer: DraftOffer) {
      const gt = useGT();
      const [notice, setNotice] = useState<string | null>(null);
      const offerKey = `${targetKey}:${offer.skill?.path ?? ""}:${offer.brief ? "brief" : "msg"}:${offer.text}`;
      const [shownKey, setShownKey] = useState(offerKey);
      if (shownKey !== offerKey) {
        setShownKey(offerKey);
        setNotice(null);
      }
      const inMessage = useComposerDraftStore(
        (state) => findOfferInDraft(state.getComposerDraft(draftTarget), offer) !== null,
      );
      const onAdd = () => {
        const current = targetRef.current;
        const result = addOfferToComposer({
          threadRef: current.threadRef,
          draftId: current.draftId,
          composer: current.composer.current,
          ready: current.ready,
          offer,
          expectedIdentity: current.expectedIdentity,
        });
        if (!result.ok) {
          setNotice(
            result.reason === "quote-too-long"
              ? gt`Too long to add to the message (${{ length: String(result.length ?? 0) }} characters; limit ${{ limit: String(result.limit ?? 0) }}). Copy it instead.`
              : result.reason === "message-too-long"
                ? gt`Adding this would exceed T3’s message limit. Copy it instead.`
                : result.reason === "code-block"
                  ? offer.brief
                    ? gt`Your message ends inside a code block. Close it, then add the brief.`
                    : gt`Your message ends inside a code block. Close it, then add the skill.`
                  : result.reason === "ambiguous"
                    ? gt`Contains command or mention syntax. Copy it instead.`
                    : gt`Message unavailable or changed. Copy the text instead.`,
          );
          return false;
        }
        setNotice(null);
        return true;
      };
      const onRemove = () => {
        const current = targetRef.current;
        const result = removeOfferFromComposer({
          threadRef: current.threadRef,
          draftId: current.draftId,
          composer: current.composer.current,
          ready: current.ready,
          offer,
          expectedIdentity: current.expectedIdentity,
        });
        if (!result.ok) {
          setNotice(gt`Message unavailable or changed. Remove it from the message directly.`);
          return false;
        }
        setNotice(null);
        return true;
      };
      return (
        <div className="ch-panel-offer">
          <AddToMessage
            label={offer.brief ? gt`Add brief to message` : gt`Add to message`}
            removeLabel={gt`Remove from message`}
            variant="default"
            title={readDestination(stableRef, draftId)?.label ?? undefined}
            className="ch-btn ch-primary"
            removeClassName="ch-btn"
            inMessage={inMessage}
            onAdd={onAdd}
            onRemove={onRemove}
          />
          {notice && <p role="alert">{notice}</p>}
        </div>
      );
    }
    return AddSkillAction;
  }, [targetKey, draftId, environmentId, threadId]);
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {maximized && destination && (
        <div
          data-testid="skills-panel-destination"
          className="border-b border-border/70 bg-muted/40 px-3.5 py-1.5 text-xs text-muted-foreground"
        >
          <span className="font-medium text-foreground">{gt`Message: ${{ destination: destination.label }}`}</span>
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
