import { ArrowRight, RotateCcw } from "lucide-react";
import { useDeskState } from "./memory";
import { useDeskText } from "./DeskText";
import { CopyText, SaveText } from "./Actions";
import { DraftAction } from "./DraftAction";
import { textLimit } from "./encounter";
import type { ReactNode } from "react";

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function Staffing({ next }: { next: () => void }) {
  const t = useDeskText();
  const [count, set] = useDeskState("meetings", 4);
  const a = 80 + 6 * count;
  const b = 92 + 3 * count;
  return (
    <div className="trial">
      <div className="r-head">
        <span className="eyebrow">{t.worked}</span>
        <button className="link" onClick={() => set(4)}>
          <RotateCcw />
          {t.reset}
        </button>
      </div>
      <h2>{t.staffing}</h2>
      <div className="slider">
        <label>
          {t.meetings}
          <output>{count}</output>
          <input
            aria-label={t.meetings}
            type="range"
            min={0}
            max={10}
            value={count}
            onChange={(e) => set(+e.currentTarget.value)}
          />
        </label>
      </div>
      {(
        [
          [t.planA, 80, 6, a],
          [t.planB, 92, 3, b],
        ] as const
      ).map(([title, fixed, people, v], i) => (
        <div key={i} className={"out plan" + i}>
          <div className="r-head">
            <b>{title}</b>
            <span>{t.staff(String(fixed), String(people), String(count))}</span>
            <strong>{t.hours(String(v))}</strong>
          </div>
          <div className="meter">
            <div style={{ width: (v / 140) * 100 + "%" }} />
          </div>
        </div>
      ))}
      <p aria-live="polite">
        {a === b ? t.equal : t.fewer(a < b ? t.planA : t.planB, String(Math.abs(a - b)))}
      </p>
      <p>{t.attendance}</p>
      <button className="link" onClick={next}>
        {t.guides.starts[1][1]} <ArrowRight />
      </button>
    </div>
  );
}

export function Spreadsheet() {
  const t = useDeskText();
  const [hours, setHours] = useDeskState("hours", 112);
  const [rate, setRate] = useDeskState("rate", 160);
  const difference = (hours - 100) * (rate - 150);
  return (
    <div className="trial">
      <div className="r-head">
        <span className="eyebrow">{t.worked}</span>
        <button
          className="link"
          onClick={() => {
            setHours(112);
            setRate(160);
          }}
        >
          <RotateCcw />
          {t.reset}
        </button>
      </div>
      <h2>{t.fee}</h2>
      <p>{t.issued}</p>
      <div className="slider">
        <label>
          {t.proposedHours}
          <output>{hours}</output>
          <input
            type="range"
            aria-label={t.proposedHours}
            min={80}
            max={150}
            value={hours}
            onChange={(e) => setHours(+e.currentTarget.value)}
          />
        </label>
        <label>
          {t.rate}
          <output>{money.format(rate)}</output>
          <input
            type="range"
            aria-label={t.rate}
            min={100}
            max={225}
            step={5}
            value={rate}
            onChange={(e) => setRate(+e.currentTarget.value)}
          />
        </label>
      </div>
      <div aria-live="polite">
        <div className="r-head amount">
          <span>{t.proposedFee}</span>
          <strong>{money.format(hours * rate)}</strong>
        </div>
        <div className="r-head amount">
          <span>{t.difference}</span>
          <strong>{money.format(hours * rate - 15000)}</strong>
        </div>
        <table className="split">
          <thead>
            <tr>
              <td />
              <th scope="col">{t.rateEffect}</th>
              <th scope="col">{t.hoursEffect}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t.rateFirst}</th>
              <td>{money.format(100 * (rate - 150))}</td>
              <td>{money.format((hours - 100) * rate)}</td>
            </tr>
            <tr>
              <th scope="row">{t.hoursFirst}</th>
              <td>{money.format(hours * (rate - 150))}</td>
              <td>{money.format((hours - 100) * 150)}</td>
            </tr>
          </tbody>
        </table>
        <p>{difference ? t.effect(money.format(Math.abs(difference))) : t.same}</p>
      </div>
      <p>{t.feeQuestion}</p>
      <details>
        <summary>{t.sheetHint}</summary>
        <p>{t.sheetInput}</p>
        <code>=COUNT(B2:C3)=4</code>
        <p>{t.rateFirst}</p>
        <code>=B2*(C3-C2)</code> · <code>=(B3-B2)*C3</code>
        <p>{t.hoursFirst}</p>
        <code>=B3*(C3-C2)</code> · <code>=(B3-B2)*C2</code>
      </details>
    </div>
  );
}

// A person's own request is usable even when their edition has no method-development Skill.
export function Method({ children, brief }: { children: ReactNode; brief?: ReactNode }) {
  const t = useDeskText();
  const [blank, setBlank] = useDeskState("blank", false);
  const [request, setRequest] = useDeskState("method-request", "");
  return (
    <>
      {brief ?? (
        <>
          <label className="ch-prompt">
            <span>{t.methodPrompt}</span>
            <textarea
              rows={3}
              value={request}
              maxLength={textLimit}
              aria-label={t.methodPrompt}
              placeholder={t.methodHint}
              data-desk-field="request"
              onChange={(e) => setRequest(e.currentTarget.value)}
            />
          </label>
          <div className="ch-tools method-tools">
            <CopyText body={request} label={t.copyRequest} />
            {request.trim() && <SaveText name="request.txt" label={t.saveRequest} body={request} />}
            <DraftAction text={request} />
          </div>
        </>
      )}
      <div className="method-grid">
        <div className="trial">
          <span className="eyebrow">{t.worked}</span>
          <h2>{t.compareEstimates}</h2>
          <p>{t.estimation}</p>
          <div className="switch">
            <button aria-pressed={!blank} onClick={() => setBlank(false)}>
              {t.filled}
            </button>
            <button aria-pressed={blank} onClick={() => setBlank(true)}>
              {t.empty}
            </button>
          </div>
          <p aria-live="polite">{blank ? t.blankEffect : t.defaultEffect}</p>
          <p>{t.whatNext}</p>
        </div>
        <section className="related">
          <h2>{t.chooseWay}</h2>
          {children}
        </section>
      </div>
    </>
  );
}
