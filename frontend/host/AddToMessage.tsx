import { CheckIcon, MessageSquarePlusIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useState } from "react";
import { Button } from "~/components/ui/button";

/** Adds a quote or skill to the message, and shows that it did: the message can be out of sight. */
export function AddToMessage(props: {
  readonly label: string;
  /** Whether there was something to add. */
  readonly onAdd: () => Promise<boolean>;
  readonly variant?: "ghost" | "default" | "outline";
  readonly className?: string;
  readonly disabled?: boolean;
  readonly title?: string | undefined;
}) {
  const gt = useGT();
  const [added, setAdded] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (added === 0) return;
    const timer = setTimeout(() => setAdded(0), 2_000);
    return () => clearTimeout(timer);
  }, [added]);
  return (
    <Button
      type="button"
      size="sm"
      variant={props.variant ?? "ghost"}
      disabled={props.disabled || busy}
      title={props.title}
      className={props.className ? `shrink-0 ${props.className}` : "shrink-0"}
      onClick={() => {
        if (busy) return;
        setBusy(true);
        void props
          .onAdd()
          .then((done) => done && setAdded((count) => count + 1))
          .finally(() => setBusy(false));
      }}
    >
      {added ? <CheckIcon aria-hidden="true" /> : <MessageSquarePlusIcon aria-hidden="true" />}
      <span aria-live="polite">{added ? gt`Added to message` : props.label}</span>
    </Button>
  );
}
