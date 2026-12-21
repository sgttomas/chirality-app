import { useRef, useState } from "react";
import {
  ArrowLeftRight,
  ChevronDown,
  ListChecks,
  LockKeyhole,
  PenLine,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { ConfirmChange, CopyText, OpenFile, SaveText, copyBytes } from "./Actions";
import { DraftAction } from "./DraftAction";
import {
  type Case,
  type Placement,
  type Side,
  blank,
  examples,
  filename,
  isExample,
  maxCaseBytes,
  packet,
  parseCase,
  placements,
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
  const previous = !isExample(work.trial)
    ? work.trial
    : work.previous === next
      ? null
      : work.previous;
  return { trial: next, observing: false, previous, showNotes: false };
}

type FieldProps = {
  label: string;
  value: string;
  set: (value: string) => void;
  placeholder: string;
  rows?: number;
  locked?: boolean;
};

function Wording({ label, value, set, placeholder, rows = 3, locked = false }: FieldProps) {
  return (
    <label className="ch-prompt">
      <span>{label}</span>
      <textarea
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
  const label = side.toUpperCase();
  const field = side === "a" ? "evidenceA" : "evidenceB";
  const messages = packet(trial, side);
  return (
    <section aria-label={"Arrangement " + label} className={"ch-variant ch-" + side}>
      <header>
        <strong>{label}</strong>
        <select
          aria-label={"Instruction in " + label}
          value={trial[side]}
          disabled={recorded(trial) || observing}
          onChange={(e) => update({ [side]: e.currentTarget.value as Placement })}
        >
          {Object.entries(placements).map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </header>
      {observing ? (
        <div className="ch-pad">
          <Wording
            label={"What happened in " + label + "?"}
            rows={6}
            value={trial[field]}
            set={(value) => update({ [field]: value })}
            placeholder="What reached the agent? What did it use? What did you have to correct?"
          />
          <details className="ch-recap">
            <summary>See prepared text</summary>
            {messages.map(({ title, text }) => (
              <div key={title}>
                <h4>{title}</h4>
                <p>{text}</p>
              </div>
            ))}
          </details>
        </div>
      ) : ready(trial, side) ? (
        messages.map((part, index) => (
          <div className="ch-packet" key={part.title}>
            <h4>{part.title}</h4>
            <p>{part.text}</p>
            <div className="ch-tools">
              <CopyText
                body={part.text}
                label={index === 0 ? "Copy " + label : "Copy separately"}
              />
              {part.kind === "file" ? (
                <SaveText name="reference-note.md" body={part.text} label="Save file" />
              ) : (
                <DraftAction text={part.text} />
              )}
            </div>
          </div>
        ))
      ) : (
        <p className="ch-pad ch-hint">
          {trial.request.trim() ? "Add an instruction or leave it out." : "Add a request above."}
        </p>
      )}
    </section>
  );
}

export function Comparison({
  work,
  set,
}: {
  work: ComparisonWork;
  set: (work: ComparisonWork) => void;
}) {
  const { trial, observing, previous } = work;
  const [pending, setPending] = useState<Case | null>(null);
  const [error, fail] = useState(false);
  const revision = useRef(0);
  const locked = recorded(trial);
  const canCompare = locked || (ready(trial, "a") && ready(trial, "b"));
  function cancel() {
    revision.current++;
    fail(false);
    setPending(null);
  }
  function update(patch: Partial<Case>) {
    cancel();
    set({ ...work, trial: { ...trial, ...patch } });
  }
  function replace(next: Case) {
    cancel();
    set(changeCase(work, next));
  }
  function select(next: Case) {
    cancel();
    if (isExample(trial)) replace(next);
    else setPending(next);
  }
  async function load(file: File) {
    cancel();
    const request = revision.current;
    try {
      const source = await copyBytes(file, maxCaseBytes);
      if (request === revision.current) setPending(parseCase(source.replace(/^\uFEFF/, "")));
    } catch {
      if (request === revision.current) fail(true);
    }
  }
  function notes() {
    return (
      <div className="ch-fields">
        <Wording
          label="What would change your decision?"
          value={trial.question}
          locked={locked}
          placeholder="What would you want to see?"
          set={(question) => update({ question })}
        />
        <Wording
          label="When could the change get in the way?"
          value={trial.counter}
          locked={locked}
          placeholder="Try a case where this instruction could be wrong."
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
          aria-label="Case name"
          onChange={(e) => update({ name: e.currentTarget.value })}
          placeholder="Name this case"
        />
        <div className="ch-tools">
          <label className="ch-choose">
            Examples <ChevronDown aria-hidden />
            <select
              value=""
              aria-label="Choose an example or start blank"
              onChange={(e) => {
                const selected = e.currentTarget.value;
                if (selected) select(examples[Number(selected)] ?? blank);
              }}
            >
              <option value="" disabled>
                Choose a case
              </option>
              <option value="-1">Start blank</option>
              {examples.map((ex, i) => (
                <option key={ex.name} value={i}>
                  {ex.name}
                </option>
              ))}
            </select>
          </label>
          <OpenFile
            name="Open saved comparison"
            label="Open case"
            accept=".json,application/json"
            open={(file) => void load(file)}
          />
          <SaveText
            name={filename(trial.name) + ".json"}
            body={serialize(trial)}
            label="Save case"
          />
        </div>
      </div>
      {pending && (
        <ConfirmChange
          question={"Replace this case with " + (pending.name || "a blank case") + "?"}
          cancel={cancel}
          accept={() => replace(pending)}
        />
      )}
      {error && (
        <p role="alert" className="ch-note">
          Choose a saved comparison file (.json). The current case is unchanged.
        </p>
      )}
      <div className="ch-actions">
        <div className="ch-tabs" role="group" aria-label="Comparison view">
          <button
            type="button"
            aria-pressed={!observing}
            onClick={() => set({ ...work, observing: false })}
          >
            <SlidersHorizontal aria-hidden /> Prepare
          </button>
          <button
            type="button"
            aria-pressed={observing}
            disabled={!canCompare}
            onClick={() => set({ ...work, observing: true })}
          >
            <ListChecks aria-hidden /> Compare
          </button>
        </div>
        {previous && (
          <button type="button" className="ch-link" onClick={() => select(previous)}>
            <RotateCcw aria-hidden /> Previous case
          </button>
        )}
      </div>
      {locked && (
        <div className="ch-confirm">
          <LockKeyhole aria-hidden />
          <p>Keep the inputs with their observations.</p>
          <button type="button" className="ch-btn" onClick={() => replace(vary(trial))}>
            Try a variation
          </button>
        </div>
      )}
      {observing ? (
        notes()
      ) : (
        <div className="ch-fields">
          <Wording
            label="The same request"
            value={trial.request}
            set={(request) => update({ request })}
            placeholder="What would you normally ask?"
            locked={locked}
          />
          <Wording
            label="One instruction to vary"
            value={trial.cue}
            set={(cue) => update({ cue })}
            placeholder="What would you otherwise have to repeat?"
            locked={locked}
          />
        </div>
      )}
      <div className="ch-between">
        <h2>{observing ? "What changed?" : "Prepared messages"}</h2>
        {!observing && !locked && (
          <button
            className="ch-link"
            type="button"
            onClick={() => update({ a: trial.b, b: trial.a })}
          >
            <ArrowLeftRight aria-hidden /> Swap A and B
          </button>
        )}
      </div>
      <div className="ch-grid">
        <Variant side="a" trial={trial} observing={observing} update={update} />
        <Variant side="b" trial={trial} observing={observing} update={update} />
      </div>
      {trial.a === trial.b && (
        <p role="status" className="ch-note">
          Both arrangements repeat the same placement.
        </p>
      )}
      {observing ? (
        <Wording
          label="What would you keep or change, and who decides?"
          value={trial.decision}
          placeholder="Include any extra work and the next check."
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
            <PenLine aria-hidden /> What to look for <ChevronDown aria-hidden />
          </button>
          {work.showNotes && notes()}
        </div>
      )}
      <p className="ch-bottom">
        <LockKeyhole aria-hidden /> Notes stay in the saved case, outside the messages.
      </p>
    </div>
  );
}
