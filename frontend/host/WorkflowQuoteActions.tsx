import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { WorkflowRun } from "@t3tools/contracts/workflow";
import { useRouter } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { Button } from "../components/ui/button";
import { stackedThreadToast, toastManager } from "../components/ui/toast";
import { useComposerDraftStore } from "../composerDraftStore";
import { environmentCatalog } from "../connection/catalog";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import { useEnvironment } from "../state/environments";
import { prepareQuote, readDestination, reviewInChat, useVisit } from "./transfer";
import { definitionQuote, runQuote, type DefinitionSource, type RunSource } from "./workflowQuote";

type Source =
  | { readonly file: DefinitionSource }
  | { readonly run: WorkflowRun; readonly source: RunSource };

export function WorkflowQuoteActions(props: Source & { readonly environmentId: EnvironmentId }) {
  const { environmentId } = props;
  const router = useRouter();
  const gt = useGT();
  const environment = useEnvironment(environmentId);
  const server = `${environment?.label ?? environmentId} (${environmentId})`;
  const capture = () => {
    const offer =
      "file" in props
        ? definitionQuote(server, props.file)
        : runQuote(server, props.run, props.source);
    if (!offer) refuse(gt`Select text within the definition.`);
    return offer;
  };
  const refuse = (title: string) => toastManager.add(stackedThreadToast({ type: "error", title }));
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    onError: () => refuse(gt`Could not copy the quote.`),
  });
  const visit = useVisit(router.history);
  const origin = visit?.workflow ? visit.destination : null;
  useAtomValue(environmentCatalog.sessionGenerationAtom(environmentId));
  const sameDraft = useComposerDraftStore((state) => {
    if (!origin?.draftId) return true;
    const draft = state.getDraftSession(origin.draftId);
    return draft?.environmentId === environmentId && draft.threadId === origin.ref.threadId;
  });
  const available = () =>
    origin?.ref.environmentId === environmentId &&
    readDestination(origin.ref, origin.draftId)?.identity === origin.identity;

  const add = () => {
    if (!origin || !visit || !available()) {
      refuse(gt`Draft unavailable or changed. Copy the quote instead.`);
      return;
    }
    const offer = capture();
    if (!offer) return;
    // Refuse predictable failures before asking to leave an unsaved editor.
    // The mounted composer checks again with live attachments and eligibility.
    const check = prepareQuote(origin.draftId ?? origin.ref, offer);
    if (!check.ok) {
      refuse(
        check.reason === "code-block"
          ? gt`Your message ends inside a code block. Close it, then add the quote.`
          : check.reason === "quote-too-long"
            ? gt`Too long to add to the message (limit 32,000 characters). Copy it instead.`
            : gt`Adding this would exceed T3’s message limit. Copy it instead.`,
      );
      return;
    }
    // TanStack runs blockers in registration order. Check again after the
    // editor's confirmation, before a moved draft could replace this page.
    const unblock = router.history.block({
      enableBeforeUnload: false,
      blockerFn: () => {
        if (available()) return false;
        refuse(gt`Draft unavailable or changed. Copy the quote instead.`);
        return true;
      },
    });
    void reviewInChat(router, visit, offer).finally(unblock);
  };
  return (
    <div
      className="flex flex-wrap items-center gap-1"
      onPointerDown={(event) => {
        if ("file" in props) event.preventDefault();
      }}
    >
      {origin && sameDraft && available() && (
        <Button type="button" size="xs" variant="ghost" title={origin.label} onClick={add}>
          <T>Add to message</T>
        </Button>
      )}
      <Button
        type="button"
        size="xs"
        variant="ghost"
        onClick={() => {
          const offer = capture();
          if (offer) copyToClipboard(offer.quote.text + "\n\n" + offer.text);
        }}
      >
        {isCopied ? gt`Copied` : gt`Copy`}
      </Button>
    </div>
  );
}
