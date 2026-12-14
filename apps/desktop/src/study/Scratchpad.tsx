import { useRef, useState } from "react";
import { Icon } from "@chirality/engine-ui";
import type { AgentSession } from "../agent";
import { Contribution } from "./Contribution";
import {
  compare, decline, keep, offer, propose, vary,
  type Basis, type Item, type Pair, type Proposal, type Subject,
} from "../../work/src/index";

const blank: Pair = {
  kind: "pair", id: "accounts", relationship: null,
  left: { kind: "item", id: "A", text: "" },
  right: { kind: "item", id: "B", text: "" },
};

const writing = { autoComplete: "off", spellCheck: false } as const;

function basis(subject: Pair, revision: number): Basis {
  return {
    subject, revision: String(revision), source: "scratchpad", view: "spread",
    filter: null, availability: "copy", ambiguity: null,
  };
}

export function asPair(subject: Subject): Pair {
  if (subject.kind !== "pair") throw Error("This view needs a pair of accounts");
  return subject;
}

function Account({ item, onEdit }: { item: Item; onEdit: (item: Item) => void }) {
  return (
    <label className="account">
      <span className="account-label">Account <span className="account-letter">{item.id}</span></span>
      <textarea aria-label={"Account " + item.id} {...writing}
        placeholder="Write or paste a passage…" value={item.text}
        onChange={e => onEdit({ ...item, text: e.target.value })} />
    </label>
  );
}

function Snapshot({ pair }: { pair: Pair }) {
  return (
    <div className="snapshot">
      {[pair.left, pair.right].map(item => (
        <blockquote key={item.id}>
          <span className="account-letter">{item.id}</span>
          <p>{item.text}</p>
        </blockquote>
      ))}
    </div>
  );
}

function Kept({ original, remove }: { original: Pair; remove: () => void }) {
  const [copy, edit] = useState(original);
  return (
    <section className="alternative kept" aria-label="Kept copy">
      <header>
        <h2><Icon name="check" /> Kept copy</h2>
        <button className="quiet" onClick={remove}><Icon name="x" /> Remove copy</button>
      </header>
      <Snapshot pair={copy} />
      <textarea aria-label="Relationship in kept copy" {...writing} placeholder="No relationship" value={copy.relationship ?? ""}
        onChange={e => edit(asPair(vary(copy, e.target.value)))} />
    </section>
  );
}

type Copy = { id: number; value: Pair };

export function Scratchpad({ session }: { session: AgentSession }) {
  const [pair, setPair] = useState(blank);
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState<Proposal | null>(null);
  const [copies, setCopies] = useState<Copy[]>([]);
  const next = useRef(0);
  const relationship = useRef<HTMLTextAreaElement>(null);
  const current = basis(pair, revision);

  function edit(value: Pair) {
    setPair(value);
    setRevision(r => r + 1);
  }

  function begin() {
    setDraft(propose(offer(current, "indicated"), pair.relationship ?? ""));
  }

  function finish(proposal: Proposal, retain: boolean) {
    const result = retain ? keep(proposal, current) : decline(proposal, current);
    if (result.state === "kept") {
      const saved = { id: ++next.current, value: asPair(result.copy) };
      setCopies(previous => [saved, ...previous]);
    }
    setDraft(null);
    relationship.current!.focus();
  }

  return (
    <div className="spread">
      <div className="spread-heading">
        <h1>Two accounts</h1>
        <button className="quiet" onClick={() => edit({ ...pair, left: pair.right, right: pair.left })}>
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor"
            fill="none" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 6h14l-3.5-3.5M17 14H3l3.5 3.5" />
          </svg>
          Reverse order
        </button>
      </div>

      <div className="accounts">
        <Account key={pair.left.id} item={pair.left} onEdit={left => edit({ ...pair, left })} />
        <Account key={pair.right.id} item={pair.right} onEdit={right => edit({ ...pair, right })} />
      </div>
      <div className="connection" aria-hidden="true"><span /></div>
      <div className="relationship">
        <label htmlFor="relationship">Relationship</label>
        <div className="relation-input">
          <textarea id="relationship" ref={relationship} {...writing} placeholder="How do they relate?" rows={2}
            value={pair.relationship ?? ""} onChange={e => edit(asPair(vary(pair, e.target.value)))} />
          {pair.relationship && (
            <button className="quiet" aria-label="Withdraw relationship" title="Withdraw relationship"
              onClick={() => edit(asPair(vary(pair, "")))}><Icon name="x" /></button>
          )}
        </div>
        <button className="primary" onClick={begin}
          disabled={!!draft || !pair.left.text.trim() || !pair.right.text.trim()}>
          <Icon name="fork" /> Try a variation
        </button>
      </div>

      {draft && (
        <section className="alternative variation" aria-label="Variation">
          <header>
            <h2>Variation</h2>
            {compare(draft.offer, current).decision.state === "pause" && <span role="status">Based on an earlier version</span>}
          </header>
          <Snapshot pair={asPair(draft.alternative)} />
          <textarea aria-label="Alternative relationship" {...writing} autoFocus placeholder="Try another relationship…"
            value={asPair(draft.alternative).relationship ?? ""}
            onChange={e => setDraft(propose(draft.offer, e.target.value))} />
          <div className="variation-actions">
            <button className="quiet" onClick={() => setDraft(propose(draft.offer, asPair(draft.offer.basis.subject).relationship ?? ""))}>
              <Icon name="undo" /> Restore
            </button>
            <button onClick={() => finish(draft, false)}>Discard</button>
            <button className="primary" onClick={() => finish(draft, true)}>Keep a copy</button>
          </div>
        </section>
      )}

      {copies.map(copy => (
        <Kept key={copy.id} original={copy.value} remove={() => setCopies(list => list.filter(item => item.id !== copy.id))} />
      ))}
      <Contribution pair={pair} revision={revision} session={session}
        variation={draft ? asPair(draft.alternative).relationship : null} />
    </div>
  );
}
