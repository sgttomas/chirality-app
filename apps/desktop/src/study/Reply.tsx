import { useState } from "react";
import { decline, keep, propose, type Pair } from "../../work/src/index";
import { passageText, passages, purposes, selected, type CopyRecord, type Recipient } from "./passages";

export function Address({ to }: { to: Recipient }) {
  return <div className="copy-address">
    <strong>{to.label}</strong>
    <span>{to.destination.project} / {to.destination.thread}</span>
  </div>;
}

export function Reply({ entry, pair, revision, variation }: {
  entry: CopyRecord; pair: Pair; revision: number; variation: string | null;
}) {
  const [shared, confirm] = useState<boolean | null>(entry.confirmed ? true : null);
  const [withdrawn, withdraw] = useState(entry.withdrawn);
  const [outcome, report] = useState("unknown");
  const [reply, edit] = useState("");
  const [decision, decide] = useState<"declined" | "kept" | null>(null);
  const { original } = entry;

  function finish(retain: boolean) {
    const basis = original.basis;
    const ids = basis.subject.id.split(",");
    const now = selected(passages(pair, variation).filter(row => ids.includes(row.id)), revision, basis.filter!, entry.note);
    const proposal = propose(original, reply);
    const result = retain ? keep(proposal, now) : decline(proposal, now);
    decide(result.state);
    edit(result.state === "kept" ? passageText(result.copy) : "");
  }

  return (
    <section className="reply" aria-label={shared ? "Shared copy" : "Earlier copy"}>
      <h3>{shared === null ? "Sharing unconfirmed" : shared ? "Shared by you" : "Not shared"}</h3>
      <div className="copy-meta">
        <span>{original.origin === "indicated" ? "Selected by you" : "Suggested by agent"}</span>
        <span>{purposes[original.use!.purpose]}</span>
      </div>
      <Address to={entry.recipient} />
      <pre aria-label={shared ? "Shared passages" : "Earlier passages"}>{entry.copy}</pre>
      {entry.duty && <p>Record to keep separately · {entry.duty}</p>}
      {shared === null && <>
        {withdrawn && <p>Permission withdrawn</p>}
        <div className="offer-actions">
          <button onClick={() => confirm(true)}>I shared the earlier copy</button>
          <button onClick={() => confirm(false)}>I did not share it</button>
        </div>
      </>}
      {shared && <div className="review-copy">
        {withdrawn ? <p role="status">Permission withdrawn. The earlier copy remains with the recipient.</p> :
          <button className="quiet" onClick={() => withdraw(true)}>Withdraw permission</button>}
        <label>Reported outcome
          <select value={outcome} onChange={e => report(e.target.value)}>
            <option value="unknown">Unknown</option>
            <option value="refused">Refused</option>
            <option value="applied">Applied</option>
          </select>
        </label>
        {!decision && <>
          <label>Reply
            <textarea rows={3} spellCheck={false} autoComplete="off" placeholder="Paste a reply to compare…"
              value={reply} onChange={e => edit(e.target.value)} />
          </label>
          <div className="offer-actions">
            <button disabled={!reply.trim()} onClick={() => finish(false)}>Decline reply</button>
            <button disabled={!reply.trim()} onClick={() => finish(true)}>Keep reply separately</button>
          </div>
        </>}
        {decision === "declined" && <p>Reply declined</p>}
        {decision === "kept" && <blockquote aria-label="Kept reply">{reply}</blockquote>}
      </div>}
    </section>
  );
}
