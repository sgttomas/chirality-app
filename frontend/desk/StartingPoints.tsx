import { useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { ConfirmChange, CopyText } from "./Actions";
import { isExample, startingPoints, type Case } from "./encounter";

export function matchesTopic(query: string) {
  return (
    !query.trim() ||
    startingPoints.some(({ title, example }) =>
      (title + " " + example.name + " " + example.cue)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
  );
}

export function StartingPoints({ current, onTry }: { current: Case; onTry: (next: Case) => void }) {
  const [pending, setPending] = useState<Case | null>(null);
  return (
    <section className="ch-heading">
      <div className="ch-kicker">Workshop</div>
      <h1>Where could you intervene?</h1>
      <p className="ch-lede">Take one instruction, or try it on a sample request.</p>
      <div className="ch-points">
        {startingPoints.map(({ title, example }) => (
          <details key={title}>
            <summary>
              <span>
                {title}
                <small>{example.name}</small>
              </span>
              <ChevronRight aria-hidden />
            </summary>
            <p>{example.cue}</p>
            <div className="ch-tools">
              <CopyText body={example.cue} label="Copy instruction" />
              <button
                type="button"
                className="ch-link"
                onClick={() => (isExample(current) ? onTry(example) : setPending(example))}
              >
                Try this comparison <ArrowRight aria-hidden />
              </button>
            </div>
            {pending === example && (
              <ConfirmChange
                question={"Replace the current case with " + example.name + "?"}
                cancel={() => setPending(null)}
                accept={() => onTry(example)}
              />
            )}
          </details>
        ))}
      </div>
    </section>
  );
}
