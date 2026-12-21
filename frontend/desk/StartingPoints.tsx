import { useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { english, type DeskLanguage } from "./deskLanguage";
import { useDeskText } from "./DeskText";
import { ConfirmChange, CopyText } from "./Actions";
import { isExample, startingPoints, type Case } from "./encounter";

export function matchesTopic(query: string, t: DeskLanguage = english) {
  return (
    !query.trim() ||
    startingPoints.some(({ topic, example }) =>
      [t.topics[topic], english.topics[topic], example.name, example.cue]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
  );
}

export function StartingPoints({ current, onTry }: { current: Case; onTry: (next: Case) => void }) {
  const t = useDeskText();
  const [pending, setPending] = useState<Case | null>(null);
  return (
    <section className="ch-heading">
      <div className="ch-kicker">{t.workshop}</div>
      <h1>{t.interventions}</h1>
      <p className="ch-lede">{t.topicHint}</p>
      <div className="ch-points">
        {startingPoints.map(({ topic, example }) => (
          <details key={topic}>
            <summary>
              <span>
                {t.topics[topic]}
                <small>{example.name}</small>
              </span>
              <ChevronRight aria-hidden />
            </summary>
            <p>{example.cue}</p>
            <div className="ch-tools">
              <CopyText body={example.cue} label={t.copyInstruction} />
              <button
                type="button"
                className="ch-link"
                onClick={() => (isExample(current) ? onTry(example) : setPending(example))}
              >
                {t.tryComparison} <ArrowRight aria-hidden />
              </button>
            </div>
            {pending === example && (
              <ConfirmChange
                question={t.replaceCurrent(example.name)}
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
