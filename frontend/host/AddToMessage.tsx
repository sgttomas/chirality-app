import { CheckIcon, MessageSquarePlusIcon, XIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useState } from "react";
import { Button } from "~/components/ui/button";

/** Adds a quote, skill or brief to the message, showing state or letting the person remove it. */
export function AddToMessage(props: {
  readonly label: string;
  /** Whether there was something to add. */
  readonly onAdd: () => boolean | Promise<boolean>;
  /** When provided, the button reflects whether the item is already in the message and toggles to Remove. */
  readonly inMessage?: boolean | undefined;
  readonly onRemove?: (() => boolean | Promise<boolean>) | undefined;
  readonly removeLabel?: string | undefined;
  readonly removeClassName?: string | undefined;
  readonly variant?: "ghost" | "default" | "outline";
  readonly className?: string;
  readonly disabled?: boolean;
  readonly title?: string | undefined;
}) {
  const gt = useGT();
  const [added, setAdded] = useState(0);
  const [busy, setBusy] = useState(false);
  const stateful = props.inMessage !== undefined && props.onRemove !== undefined;
  const inMessage = stateful && props.inMessage === true;
  useEffect(() => {
    if (stateful || added === 0) return;
    const timer = setTimeout(() => setAdded(0), 2_000);
    return () => clearTimeout(timer);
  }, [stateful, added]);
  const className = inMessage
    ? (props.removeClassName ?? "ch-btn")
    : (props.className ?? undefined);
  return (
    <Button
      type="button"
      size="sm"
      variant={inMessage ? "outline" : (props.variant ?? "ghost")}
      disabled={props.disabled || busy}
      title={props.title}
      className={className ? `shrink-0 ${className}` : "shrink-0"}
      onClick={(event) => {
        if (event.detail > 1 || busy) return;
        if (!stateful && added > 0) return;
        const action = inMessage ? props.onRemove! : props.onAdd;
        const result = action();
        if (result instanceof Promise) {
          setBusy(true);
          void result
            .then((done) => {
              if (!stateful && done) setAdded((count) => count + 1);
            })
            .finally(() => setBusy(false));
          return;
        }
        if (!stateful && result) setAdded((count) => count + 1);
      }}
    >
      {inMessage ? (
        <XIcon aria-hidden="true" />
      ) : !stateful && added ? (
        <CheckIcon aria-hidden="true" />
      ) : (
        <MessageSquarePlusIcon aria-hidden="true" />
      )}
      <span aria-live="polite">
        {inMessage
          ? (props.removeLabel ?? gt`Remove from message`)
          : !stateful && added
            ? gt`Added to message`
            : props.label}
      </span>
    </Button>
  );
}
