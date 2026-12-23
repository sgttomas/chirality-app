import { CheckIcon, MessageSquarePlusIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useState } from "react";
import { Button } from "~/components/ui/button";

/** Adds a quote to the message, and shows that it did: the message can be out of sight. */
export function AddToMessage(props: {
  readonly label: string;
  /** Whether there was something to add. */
  readonly onAdd: () => Promise<boolean>;
}) {
  const gt = useGT();
  const [added, setAdded] = useState(0);
  useEffect(() => {
    if (added === 0) return;
    const timer = setTimeout(() => setAdded(0), 2_000);
    return () => clearTimeout(timer);
  }, [added]);
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="shrink-0"
      onClick={() => void props.onAdd().then((done) => done && setAdded((count) => count + 1))}
    >
      {added ? <CheckIcon aria-hidden="true" /> : <MessageSquarePlusIcon aria-hidden="true" />}
      <span aria-live="polite">{added ? gt`Added to message` : props.label}</span>
    </Button>
  );
}
