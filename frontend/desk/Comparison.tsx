import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ChevronDown,
  ListChecks,
  LockKeyhole,
  PenLine,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { useDeskText } from "./DeskText";
import { ConfirmChange, CopyText, OpenFile, SaveText, copyBytes } from "./Actions";
import { DraftAction } from "./DraftAction";
import {
  type Case,
  type Placement,
  type Side,
  blank,
  filename,
  isBlank,
  maxCaseBytes,
  packet,
  parseCase,
  ready,
  recorded,
  serialize,
  textLimit,
  vary,
} from "./encounter";

export type ComparisonWork = {
  trial: Case;
  observing: boolean;
  previous: Case | null;
  showNotes: boolean;
};

export function changeCase(work: ComparisonWork, next: Case): ComparisonWork {
  const previous = !isBlank(work.trial)
    ? work.trial
    : work.previous === next
      ? null
      : work.previous;
  return { trial: next, observing: false, previous, showNotes: false };
}

type FieldProps = {
  field: keyof Case;
  label: string;
  value: string;
  set: (value: string) => void;
  placeholder: string;
  rows?: number;
  locked?: boolean;
};

function Wording({ field, label, value, set, placeholder, rows = 3, locked = false }: FieldProps) {
  return (
    <label className="ch-prompt">
      <span>{label}</span>
      <textarea
        data-desk-field={field}
        aria-label={label}
        value={value}
        rows={rows}
        maxLength={textLimit}
        readOnly={locked}
        placeholder={placeholder}
        onChange={(e) => set(e.currentTarget.value)}
      />
    </label>
  );
}

function Variant({
  side,
  trial,
  observing,
  update,
}: {
  side: Side;
  trial: Case;
  observing: boolean;
  update: (patch: Partial<Case>) => void;
}) {
  const t = useDeskText();
  const label = side.toUpperCase();
  const field = side === "a" ? "evidenceA" : "evidenceB";
  const messages = packet(trial, side);
  const heading = (part: (typeof messages)[number], index: number) =>
    index === 0 ? t.opening : part.kind === "file" ? t.separateFile : t.placements.later;
  return (
    <section aria-label={t.arrangement(label)} className={"ch-variant ch-" + side}>
      <header>
        <strong>{label}</strong>
        <select
          aria-label={t.instructionIn(label)}
          value={trial[side]}
          disabled={recorded(trial) || observing}
          onChange={(e) => update({ [side]: e.currentTarget.value as Placement })}
        >
          {Object.entries(t.placements).map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </header>
      {observing ? (
        <div className="ch-pad">
          <Wording
            field={field}
            label={t.happened(label)}
            rows={6}
            value={trial[field]}
            set={(value) => update({ [field]: value })}
            placeholder={t.observationHint}
          />
          <details className="ch-recap">
            <summary>{t.seePrepared}</summary>
            {messages.map((part, index) => (
              <div key={part.title}>
                <h4>{heading(part, index)}</h4>
                <p>{part.text}</p>
              </div>
            ))}
          </details>
        </div>
      ) : ready(trial, side) ? (
        messages.map((part, index) => (
          <div className="ch-packet" key={part.title}>
            <h4>{heading(part, index)}</h4>
            <p>{part.text}</p>
            <div className="ch-tools">
              <CopyText body={part.text} label={index === 0 ? t.copySide(label) : t.separate} />
              {part.kind === "file" ? (
                <SaveText name="reference-note.md" body={part.text} label={t.saveFile} />
              ) : (
                <DraftAction text={part.text} />
              )}
            </div>
          </div>
        ))
      ) : (
        <p className="ch-pad ch-hint">{trial.request.trim() ? t.addInstruction : t.addRequest}</p>
      )}
    </section>
  );
}

export type ComparisonProps = {
  work: ComparisonWork;
  set: (work: ComparisonWork) => void;
};

export function useCasePicker({ work, set }: ComparisonProps) {
  const t = useDeskText();
  const { trial } = work;
  const [pending, setPending] = useState<Case | null>(null);
  const [error, fail] = useState(false);
  const revision = useRef(0);
  useLayoutEffect(
    () => () => {
      revision.current++;
    },
    [],
  );
  function cancel() {
    revision.current++;
    fail(false);
    setPending(null);
  }
  function replace(next: Case) {
    cancel();
    set(changeCase(work, next));
  }
  function select(next: Case) {
    cancel();
    if (isBlank(trial)) replace(next);
    else setPending(next);
  }
  async function load(file: File) {
    cancel();
    const request = revision.current;
    try {
      const source = await copyBytes(file, maxCaseBytes);
      const next = parseCase(source.replace(/^\uFEFF/, ""));
      if (request === revision.current) select(next);
    } catch {
      if (request === revision.current) fail(true);
    }
  }
  const picker = (
    <OpenFile
      name={t.openSaved}
      label={t.openCase}
      accept=".json,application/json"
      open={(file) => void load(file)}
    />
  );
  const feedback = (
    <>
      {pending && (
        <ConfirmChange
          question={
            pending.name.trim()
              ? t.replaceWith(pending.name)
              : isBlank(pending)
                ? t.replaceBlank
                : t.replaceUnnamed
          }
          cancel={cancel}
          accept={() => replace(pending)}
        />
      )}
      {error && (
        <p role="alert" className="ch-note">
          {t.caseError}
        </p>
      )}
    </>
  );
  return { picker, feedback, cancel, select, replace };
}

export function Comparison({ work, set }: ComparisonProps) {
  const t = useDeskText();
  const { trial, observing, previous } = work;
  const { picker, feedback, cancel, select, replace } = useCasePicker({ work, set });
  const locked = recorded(trial);
  const canCompare = locked || (ready(trial, "a") && ready(trial, "b"));
  function update(patch: Partial<Case>) {
    cancel();
    set({ ...work, trial: { ...trial, ...patch } });
  }
  function notes() {
    return (
      <div className="ch-fields">
        <Wording
          field="question"
          label={t.changeDecision}
          value={trial.question}
          locked={locked}
          placeholder={t.wantToSee}
          set={(question) => update({ question })}
        />
        <Wording
          field="counter"
          label={t.downside}
          value={trial.counter}
          locked={locked}
          placeholder={t.contrary}
          set={(counter) => update({ counter })}
        />
      </div>
    );
  }
  return (
    <div className="ch-trial">
      <div className="ch-titleline">
        <input
          className="ch-case-title"
          maxLength={140}
          value={trial.name}
          aria-label={t.caseName}
          onChange={(e) => update({ name: e.currentTarget.value })}
          placeholder={t.nameCase}
        />
        <div className="ch-tools">
          {!isBlank(trial) && (
            <button type="button" className="ch-btn" onClick={() => select(blank)}>
              {t.startBlank}
            </button>
          )}
          {picker}
          <SaveText
            name={filename(trial.name) + ".json"}
            body={serialize(trial)}
            label={t.saveCase}
          />
        </div>
      </div>
      {feedback}
      <div className="ch-actions">
        <div className="ch-tabs" role="group" aria-label={t.comparisonView}>
          <button
            type="button"
            aria-pressed={!observing}
            onClick={() => set({ ...work, observing: false })}
          >
            <SlidersHorizontal aria-hidden /> {t.prepare}
          </button>
          <button
            type="button"
            aria-pressed={observing}
            disabled={!canCompare}
            onClick={() => set({ ...work, observing: true })}
          >
            <ListChecks aria-hidden /> {t.observe}
          </button>
        </div>
        {previous && (
          <button type="button" className="ch-link" onClick={() => select(previous)}>
            <RotateCcw aria-hidden /> {t.previous}
          </button>
        )}
      </div>
      {locked && (
        <div className="ch-confirm">
          <LockKeyhole aria-hidden />
          <p>{t.locked}</p>
          <button type="button" className="ch-btn" onClick={() => replace(vary(trial))}>
            {t.variation}
          </button>
        </div>
      )}
      {observing ? (
        notes()
      ) : (
        <div className="ch-fields">
          <Wording
            field="request"
            label={t.request}
            value={trial.request}
            set={(request) => update({ request })}
            placeholder={t.requestHint}
            locked={locked}
          />
          <Wording
            field="cue"
            label={t.instruction}
            value={trial.cue}
            set={(cue) => update({ cue })}
            placeholder={t.instructionHint}
            locked={locked}
          />
        </div>
      )}
      <div className="ch-between">
        <h2>{observing ? t.changed : t.messages}</h2>
        {!observing && !locked && (
          <button
            className="ch-link"
            type="button"
            onClick={() => update({ a: trial.b, b: trial.a })}
          >
            <ArrowLeftRight aria-hidden /> {t.swap}
          </button>
        )}
      </div>
      <div className="ch-grid">
        <Variant side="a" trial={trial} observing={observing} update={update} />
        <Variant side="b" trial={trial} observing={observing} update={update} />
      </div>
      {trial.a === trial.b && (
        <p role="status" className="ch-note">
          {t.repeated}
        </p>
      )}
      {observing ? (
        <Wording
          field="decision"
          label={t.decision}
          value={trial.decision}
          placeholder={t.decisionHint}
          set={(decision) => update({ decision })}
        />
      ) : (
        <div className="ch-private">
          <button
            type="button"
            className="ch-link"
            aria-expanded={work.showNotes}
            onClick={() => set({ ...work, showNotes: !work.showNotes })}
          >
            <PenLine aria-hidden /> {t.observations} <ChevronDown aria-hidden />
          </button>
          {work.showNotes && notes()}
        </div>
      )}
      <p className="ch-bottom">
        <LockKeyhole aria-hidden /> {t.notes}
      </p>
    </div>
  );
}
