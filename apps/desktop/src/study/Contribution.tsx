import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "@chirality/engine-ui";
import { compare, offer, type Basis, type Decision, type Offer, type Pair, type Purpose } from "../../work/src/index";
import type { AgentSession } from "../agent";
import { message, passages, passageText, purposes, recipient, selected, type CopyRecord, type Recipient } from "./passages";
import { Address, Reply } from "./Reply";

type Props = { session: AgentSession; pair: Pair; revision: number; variation: string | null };
type Review = { original: Offer; recipient: Recipient | null; duty: string; note: string };
type Exit = "shared" | "review" | "discard";
type Reason = Extract<Decision, { state: "pause" }>["reason"];

const pause: Record<Reason, string> = {
  ambiguous: "Choose a passage before continuing.",
  changed: "The selection or source changed. Review it again.",
  destination: "Choose a conversation in Agent and review the recipient.",
  purpose: "The request changed. Review it again.",
  permission: "Permission withdrawn. Review again to share a new copy.",
  source: "The source is unavailable.",
};

function ReviewCopy({ review, current, active, purpose, onExit }: {
  review: Review; current: Basis; active: Recipient | null; purpose: Purpose;
  onExit: (next: Exit, prior: CopyRecord | null) => void;
}) {
  const [pending, setPending] = useState(review.original);
  const [follow, setFollow] = useState(false);
  const [withdrawn, withdraw] = useState(false);
  const [expired, expire] = useState<Reason | null>(null);
  const use = pending.use!;
  const { decision, selection } = compare(pending, current, {
    purpose, destination: active?.destination ?? null, permission: withdrawn ? null : use.permission,
  }, follow ? "follow" : "fixed");
  const mismatch = decision.state === "pause" && (decision.reason !== "permission" || withdrawn) ? decision.reason : null;
  useEffect(() => {
    if (mismatch) expire(mismatch);
  }, [mismatch]);
  const reason = mismatch ?? expired;
  const copy = message(use.purpose, pending);
  const chosen = review.recipient;
  // The person may already have pasted the copy. Preserve the exact offer and its
  // recipient before leaving, even if the person has not reported what happened.
  function leave(next: Exit) {
    onExit(next, use.permission && chosen ? {
      original: pending, recipient: chosen, copy, duty: review.duty, note: review.note,
      withdrawn, confirmed: next === "shared",
    } : null);
  }

  return (
    <div className="review-copy">
      <h3>Review copy</h3>
      <div className="copy-meta">
        <span>{pending.origin === "indicated" ? "Selected by you" : "Suggested by agent"}</span>
        <span>{purposes[use.purpose]}</span>
      </div>
      {chosen ? <Address to={chosen} /> : <p>No conversation chosen</p>}
      {(reason || decision.state !== "copy") && <>
        <p className="copy-limit">This is a saved copy. It gives no access to live data.</p>
        <pre aria-label="Original selection">{passageText(pending.basis.subject)}</pre>
      </>}
      <label className="check-line">
        <input type="checkbox" checked={follow} onChange={e => setFollow(e.target.checked)} />
        Follow changes to the selection
      </label>
      {selection.kind === "candidate" && (
        <div><h4>New candidate</h4><pre aria-label="New candidate">
          {selection.basis.subject.id ? passageText(selection.basis.subject) : "No passages"}
        </pre></div>
      )}
      {reason ? (
        <>
          <p role="status">{pause[reason]}</p>
          {active && <Address to={active} />}
          {active && <button disabled={!current.subject.id} onClick={() => leave("review")}>Review for this thread</button>}
          {use.permission && <button className="quiet" onClick={() => leave("shared")}>I already shared the earlier copy</button>}
        </>
      ) : decision.state === "copy" ? (
        <div className="manual-copy">
          <label>Copy and paste into the chosen thread
            <textarea value={copy} rows={8} readOnly autoFocus onFocus={e => e.target.select()} />
          </label>
          <div className="offer-actions">
            <button onClick={() => withdraw(true)}>Withdraw permission</button>
            <button className="primary" onClick={() => leave("shared")}>I shared this copy</button>
          </div>
        </div>
      ) : (
        <button className="primary" onClick={() => setPending(offer(pending.basis, pending.origin, {
          ...use, permission: use.purpose,
        }))}>Allow this copy</button>
      )}
      <button className="quiet" onClick={() => leave("discard")}>Discard review</button>
    </div>
  );
}

function Prepare({ pair, variation, revision, session, onRecord }: Props & { onRecord: (entry: CopyRecord) => void }) {
  const live = useSyncExternalStore(session.subscribe, session.current);
  const active = recipient(session, live);
  const [filter, setFilter] = useState("");
  const [chosen, choose] = useState<string[] | "visible">([]);
  const [prompt, setPrompt] = useState("");
  const [purpose, setPurpose] = useState<Purpose>("advice");
  const [inferred, setInferred] = useState(false);
  const [duty, setDuty] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [version, setVersion] = useState(0);
  // A line number can mean different text after an edit. Before a review there is
  // no saved selection to compare against, so ask for a fresh indication.
  useEffect(() => {
    if (!review) choose([]);
  }, [pair, variation]);
  const shown = passages(pair, variation).filter(row => row.text.toLowerCase().includes(filter.trim().toLowerCase()));
  const picked = shown.filter(row => chosen === "visible" || chosen.includes(row.id));
  const current = selected(picked, revision, filter, prompt);
  function prepare(target: Recipient | null, obligation = duty) {
    const original = offer(current, inferred ? "inferred" : "indicated", {
      purpose, destination: target?.destination ?? null, permission: null,
    });
    setReview({ original, recipient: target, duty: obligation, note: prompt });
    setVersion(v => v + 1);
  }
  function leave(next: Exit, prior: CopyRecord | null) {
    if (prior) {
      onRecord(prior);
      setDuty("");
    }
    if (next === "review") prepare(active, prior ? "" : duty);
    else setReview(null);
  }
  return (
    <div className="prepare">
      <div className="choose-passages">
        <div className="filter">
          <input type="search" aria-label="Filter passages" placeholder="Filter passages" value={filter}
            autoComplete="off" spellCheck={false} onChange={e => {
              if (!review && chosen === "visible") choose([]);
              setFilter(e.target.value);
            }} />
          <button className="quiet" onClick={() => choose("visible")}>Select visible</button>
          <button className="quiet" onClick={() => choose([])}>Clear</button>
        </div>
        <div className="passages" role="group" aria-label="Passages">
          {shown.map(row => (
            <label key={row.id} className="check-line">
              <input type="checkbox" checked={chosen === "visible" || chosen.includes(row.id)} onChange={e => {
                const prev = picked.map(line => line.id);
                choose(e.target.checked ? [...prev, row.id] : prev.filter(id => id !== row.id));
              }} />
              <span className="passage-id">{row.id}</span><span>{row.text}</span>
            </label>
          ))}
          {!shown.length && <span>No passages</span>}
        </div>
        <label>Purpose
          <select value={purpose} onChange={e => setPurpose(e.target.value as Purpose)}>
            {Object.entries(purposes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label>Note to include
          <textarea rows={2} placeholder="What matters about these passages?" spellCheck={false}
            autoComplete="off" value={prompt} onChange={e => setPrompt(e.target.value)} />
        </label>
        <label className="check-line">
          <input type="checkbox" checked={inferred} onChange={e => setInferred(e.target.checked)} disabled={!!review} />
          An agent suggested these passages
        </label>
        <label>Record to keep separately
          <input type="text" value={duty} autoComplete="off" spellCheck={false} disabled={!!review}
            placeholder="Optional, stays here" onChange={e => setDuty(e.target.value)} />
        </label>
      </div>
      <div className="choose-target">
        {review ? <ReviewCopy key={version} review={review} current={current} active={active}
          purpose={purpose} onExit={leave} /> : <>
          <h3>Conversation</h3>
          {active ? <Address to={active} /> : <p>Open a thread in Agent, or leave the destination open.</p>}
          <div className="offer-actions">
            <button disabled={!picked.length} onClick={() => prepare(null)}>Leave open</button>
            {active && <button disabled={!picked.length} onClick={() => prepare(active)}>Review for this thread</button>}
          </div>
        </>}
      </div>
    </div>
  );
}

export function Contribution(props: Props) {
  const [expanded, expand] = useState<boolean | null>(null);
  const [records, record] = useState<CopyRecord[]>([]);
  const [preparing, prepare] = useState(true);
  return (
    <div className="contribution">
      <button className="quiet" aria-expanded={!!expanded} onClick={() => expand(!expanded)}>
        <Icon name="chevronRight" /> {records.length ? "Contributions" : "Prepare for Agent"}
      </button>
      {expanded !== null && <div hidden={!expanded} className="contribution-content">
        {preparing ? <Prepare {...props} onRecord={entry => {
          record(previous => [...previous, entry]);
          if (entry.confirmed) prepare(false);
        }} /> : <button onClick={() => prepare(true)}><Icon name="plus" /> New selection</button>}
        {records.map((entry, index) => <Reply key={index} entry={entry} pair={props.pair}
          revision={props.revision} variation={props.variation} />)}
      </div>}
    </div>
  );
}
