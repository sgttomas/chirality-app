import { type ReactNode, type RefObject } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight } from "lucide-react";
import { CopyText } from "./Actions";
import type { Skill, SkillWork } from "./skills";
import {
  collection,
  label,
  matrixPath,
  matrixSource,
  framework,
  type Discovery,
} from "./discovery";
import type { DeskLanguage } from "./deskLanguage";
import { Plate } from "./Plates";
import { Spreadsheet } from "./TryIt";

type Row = (s: Skill, hint?: string, no?: number) => ReactNode;
export function sectionTitle(title: string, extra?: ReactNode) {
  return (
    <div className="r-head heading">
      <h1>{title}</h1>
      {extra}
    </div>
  );
}
export function catalogue(
  t: DeskLanguage,
  { grouped, other }: Discovery,
  byName: boolean,
  sort: (b: boolean) => void,
  files: Skill[],
  row: Row,
) {
  return (
    <>
      {sectionTitle(
        t.index,
        <div className="switch">
          {[t.byPurpose, t.byName].map((x, i) => (
            <button aria-pressed={(i === 1) === byName} key={i} onClick={() => sort(i === 1)}>
              {x}
            </button>
          ))}
        </div>,
      )}
      {files.length > 0 && (
        <>
          <h3 className="eyebrow">{t.openedHere}</h3>
          {files.map((s) => row(s))}
        </>
      )}
      {byName ? (
        <>{[...collection].sort((a, b) => label(a).localeCompare(label(b))).map((s) => row(s))}</>
      ) : (
        <>
          {grouped.map(({ heading, skills }) => (
            <section key={heading}>
              <h3 className="eyebrow">{heading}</h3>
              {skills.map((s) => row(s))}
            </section>
          ))}
          {!!other.length && <h3 className="eyebrow">{t.otherSkills}</h3>}
          {other.map((s) => row(s))}
        </>
      )}
    </>
  );
}
export function project(
  t: DeskLanguage,
  { paths, sheetIndex }: Discovery,
  path: number,
  trace: (n: number) => void,
  row: Row,
) {
  const { title: heading, hint: desc, options: steps } = paths[path]!;
  return (
    <>
      {sectionTitle(t.paths)}
      <div className="path-grid">
        <div className="path-list">
          {paths.map(({ title }, i) => (
            <button key={i} aria-pressed={path === i} onClick={() => trace(i)}>
              {title}
              <ChevronRight />
            </button>
          ))}
        </div>
        <div className="path-sheet">
          <h2>{heading}</h2>
          <p className="hint">{desc}</p>
          {steps.map(({ skill, text }, i) => row(skill, text, i))}
          {path === sheetIndex && <Spreadsheet />}
        </div>
      </div>
    </>
  );
}
export function questions(
  t: DeskLanguage,
  question: string,
  ask: (q: string) => void,
  carry: (b: boolean) => void,
  route: (v: "index") => void,
  main: RefObject<HTMLDivElement | null>,
  select: (s: Skill) => void,
  update: (s: Skill, w: SkillWork) => void,
  currentWork: (s: Skill) => SkillWork,
) {
  if (!framework || !matrixSource) return null;
  const { matrix, planes, examples } = framework;
  const source = matrixSource;
  return (
    <>
      {sectionTitle(t.matrixTitle)}
      <div className="matrix">
        <div className="matrix-top">
          <span />
          {planes.map((p) => (
            <b key={p}>{p}</b>
          ))}
        </div>
        {matrix.map(([perspective, ...qs]) => (
          <div className="matrix-line" key={perspective}>
            <b>{perspective}</b>
            {qs.map((q, i) => (
              <button
                key={q}
                aria-pressed={q === question}
                onClick={() => {
                  ask(q === question ? "" : q);
                  carry(false);
                  requestAnimationFrame(() =>
                    main.current?.querySelector(".focus-q")?.scrollIntoView({ block: "nearest" }),
                  );
                }}
              >
                <span>{planes[i]}</span>
                {q}
              </button>
            ))}
          </div>
        ))}
      </div>
      {question && (
        <div className="focus-q">
          <h2>{question}</h2>
          <div className="ch-tools">
            <CopyText label={t.copyQuestion} body={question} />
            <button
              className="ch-btn ch-primary"
              onClick={() => {
                carry(true);
                route("index");
              }}
            >
              {t.chooseSkill} <ArrowRight />
            </button>
            <button
              className="link"
              onClick={() => {
                ask("");
                carry(false);
              }}
            >
              {t.clear}
            </button>
          </div>
        </div>
      )}
      {examples && (
        <details className="matrix-example">
          <summary>{t.matrixExamples}</summary>
          <pre className="ch-raw">{examples}</pre>
        </details>
      )}
      <button
        className="link"
        onClick={() => {
          const s = source;
          select(s);
          update(s, { ...currentWork(s), file: matrixPath, fragment: null });
        }}
      >
        {t.matrixSource} <ArrowUpRight />
      </button>
    </>
  );
}

export function discover(
  t: DeskLanguage,
  { situations, paths }: Discovery,
  start: (id: string) => void,
  route: (view: "paths" | "situations") => void,
  trace: (index: number) => void,
  example: (i: number) => ReactNode,
  recent: Skill[],
  row: Row,
) {
  const { starts } = t.guides;
  return (
    <>
      {sectionTitle(t.explore)}
      <div className="doorways">
        {starts.map(([id, title, text], i) => (
          <button key={id} className={"door door" + i} onClick={() => start(id)}>
            <span className="print">
              <Plate i={i} />
            </span>
            <span className="door-title">{title}</span>
            <span className="door-text">{text}</span>
            <ArrowUpRight className="go" />
          </button>
        ))}
      </div>
      <div className="r-head section-head">
        <h2>{t.recognize}</h2>
        <button className="link" onClick={() => route("situations")}>
          {t.allSituations} <ArrowRight />
        </button>
      </div>
      <div className="problems">{situations.slice(0, 3).map((_, i) => example(i))}</div>
      <div className="r-head section-head">
        <h2>{t.follow}</h2>
        <button className="link" onClick={() => route("paths")}>
          {t.allPaths} <ArrowRight />
        </button>
      </div>
      <div className="path-links">
        {paths.slice(0, 3).map(({ title }, i) => (
          <button
            key={i}
            onClick={() => {
              trace(i);
              route("paths");
            }}
          >
            <span>{title}</span>
            <ChevronRight />
          </button>
        ))}
      </div>
      {!!recent.length && (
        <>
          <div className="r-head section-head">
            <h2>{t.recents}</h2>
          </div>
          {recent.map((s) => row(s))}
        </>
      )}
    </>
  );
}
