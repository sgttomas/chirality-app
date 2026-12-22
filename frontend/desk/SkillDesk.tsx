import { useDeskText } from "./DeskText";
import { useDeskState, useDeskTheme } from "./memory";
import { useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronRight,
  Compass,
  FilePenLine,
  FlaskConical,
  Grid3X3,
  MessageSquareText,
  X,
} from "lucide-react";
import { Toolbar, type View } from "./Toolbar";
import { SkillPane } from "./Pane";
import { PrepareBrief, FilePicker } from "./Handover";
import { SkillReader, SkillEditor } from "./SkillReader";
import { StartingPoints, matchesTopic } from "./StartingPoints";
import { Comparison, changeCase, type ComparisonWork } from "./Comparison";
import { checking, textLimit } from "./encounter";
import { sectionTitle, discover, catalogue, project, questions } from "./Explore";
import {
  library,
  libraryLabel,
  notice,
  templateFor,
  startWork,
  type Skill,
  type SkillWork,
} from "./skills";
import { available, collection, find, label, pick } from "./discovery";
import { Method, Staffing, Spreadsheet } from "./TryIt";
import "./desk.css";
import "./woven.css";

type Page = "compare" | "read" | "adapt" | "use";
type Trail = { skill: Skill; page: Page };
const patterns: Record<string, string[]> = {
  "develop-my-thinking": ["develop-a-method", "develop-an-instrument", "question-the-comparison"],
  "develop-a-method": ["develop-an-instrument", "create-skill", "create-workflow"],
  "develop-an-instrument": ["develop-a-method", "create-skill", "create-workflow"],
  "engineer-the-environment": ["exercise-the-system", "reflect-on-work", "software-activation"],
  "create-workflow": ["create-skill", "engineer-the-environment", "exercise-the-system"],
  "question-the-comparison": ["exercise-the-system", "discover-what-you-decided-for-me"],
};

export function SkillDesk({ standalone = false }: { standalone?: boolean }) {
  const t = useDeskText();
  const [dark, toggle] = useDeskTheme(standalone);
  const { starts } = t.guides;
  const guides = available(t.guides);
  const { captions, situations, paths } = guides;
  const [view, jump] = useDeskState<View>("view", "discover");
  const [stack, move] = useDeskState<Trail[]>("stack", []);
  const [query, search] = useDeskState("query", "");
  const [searching, setSearching] = useDeskState("searching", false);
  const [pinned, pin] = useDeskState<string[]>("pinned", []);
  const [recent, track] = useDeskState<Skill[]>("recent", []);
  const [files, load] = useDeskState<Skill[]>("files", []);
  const [work, edit] = useDeskState<Record<string, SkillWork>>("work", {});
  const [comparison, setComparison] = useDeskState<ComparisonWork>("comparison", {
    trial: checking,
    observing: false,
    previous: null,
    showNotes: false,
  });
  const [situation, choose] = useDeskState<number | null>("situation", null);
  const [path, trace] = useDeskState("path", 0);
  const [byName, sort] = useDeskState("byName", false);
  const [question, ask] = useDeskState("question", "");
  const [offer, carry] = useDeskState("offer", false);

  const finder = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const entries = [...collection, ...files];
  const results = searching ? find(query, entries, guides) : [];
  const last = stack.at(-1);
  const skill = last?.skill;
  const activeSearch = searching && !!query.trim();
  const current = activeSearch
    ? "search"
    : skill
      ? skill.id
      : view === "paths"
        ? view + path
        : view;
  const page = last?.page ?? "read";
  const where =
    current +
    "/" +
    (skill && !activeSearch
      ? page + (page === "read" ? "/" + (work[skill.id]?.file ?? "SKILL.md") : "")
      : "");
  const caption = {
    ...t,
    pins: t.pinned,
    thinking: starts[0][1],
    method: starts[1][1],
    ideas: t.otherStarts,
  }[view];
  const currentWork = (s: Skill) => work[s.id] ?? startWork(s);
  const update = (s: Skill, w: SkillWork) => edit((prev) => ({ ...prev, [s.id]: w }));
  const select = (s: Skill, mode: Page = "read", fragment: string | null = null) => {
    const w = currentWork(s);
    if (mode === "read" && (w.file !== "SKILL.md" || w.fragment !== fragment)) {
      update(s, { ...w, file: "SKILL.md", fragment });
    }
    const next = { skill: s, page: mode };
    move((prev) => [...(activeSearch ? [] : prev.filter((t) => t.skill.id !== s.id)), next]);
    setSearching(false);
    track((prev) => [s, ...prev.filter((t) => t.id !== s.id)].slice(0, 5));
  };
  const route = (v: View) => {
    jump(v);
    move([]);
    setSearching(false);
    search("");
  };
  const go = (p: Page) => {
    if (skill) move((prev) => [...prev.slice(0, -1), { skill, page: p }]);
  };
  const home = () => {
    choose(null);
    route("discover");
    main.current?.scrollTo(0, 0);
  };
  const back = () => {
    if (activeSearch) {
      search("");
      setSearching(false);
      return;
    }
    if (stack.length) {
      move((prev) => prev.slice(0, -1));
      if (stack.length === 1 && query.trim()) setSearching(true);
      return;
    }
    if (view === "situations" && situation !== null) choose(null);
    else home();
  };
  const openFile = (s: Skill) => {
    search("");
    load((old) => [...old, s]);
    select(s);
  };
  const clear = () => {
    finder.current?.focus();
    search("");
    setSearching(false);
  };
  useEffect(() => {
    if (!activeSearch && document.activeElement !== finder.current)
      main.current?.focus({ preventScroll: true });
    if (main.current && activeSearch) main.current.scrollTop = 0;
  }, [where, activeSearch, query]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !(e.target instanceof HTMLElement)) return;
      if (e.target !== document.body && !e.target.closest(".ch-desk")) return;
      const input = e.target.closest("input, textarea, select, [contenteditable]");
      if (e.key === "/" && !input && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        finder.current?.focus();
        finder.current?.select();
      }
      if (e.key === "Escape") {
        if (e.target === finder.current || activeSearch) {
          e.preventDefault();
          if (query) clear();
          else finder.current?.blur();
        } else if (!input && (stack.length || view !== "discover")) {
          e.preventDefault();
          back();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const bookmark = (s: Skill) => {
    const saved = pinned.includes(s.id);
    const title = saved ? t.unpin(label(s)) : t.pin(label(s));
    return (
      <button
        type="button"
        title={title}
        className="icon-button pin"
        aria-pressed={saved}
        aria-label={title}
        onClick={() => pin((prev) => (saved ? prev.filter((id) => id !== s.id) : [...prev, s.id]))}
      >
        <Bookmark fill={saved ? "currentColor" : "none"} />
      </button>
    );
  };
  const row = (s: Skill, hint?: string, no?: number) => {
    const source =
      s.kind === "file"
        ? t.localFile + " · " + s.method.description
        : (hint ?? captions.get(s.method.name) ?? s.method.description);
    return (
      <div className="method-row" key={s.id}>
        <button type="button" className="result" onClick={() => select(s)}>
          {no !== undefined ? <span className="num">{String(no + 1).padStart(2, "0")}</span> : null}
          <span>
            <strong>
              {label(s)}
              {currentWork(s).edit && <FilePenLine />}
            </strong>
            <small>{source}</small>
          </span>
        </button>
        {bookmark(s)}
        <button
          className="chip"
          aria-label={t.prepareFor(label(s))}
          onClick={() => select(s, "use")}
        >
          {t.brief} <ArrowUpRight />
        </button>
      </div>
    );
  };
  const browse = (i: number) => {
    route("situations");
    choose(i);
    requestAnimationFrame(() =>
      main.current?.querySelector(".question:has(.matches)")?.scrollIntoView({ block: "nearest" }),
    );
  };
  const example = (i: number) => {
    const { title, options } = situations[i]!;
    const open = view === "situations" && situation === i;
    return (
      <div className="question" key={i}>
        <button aria-expanded={open} onClick={() => (open ? choose(null) : browse(i))}>
          <span>{title}</span>
          <span className="answer">{label(options[0]!.skill)}</span>
          <ChevronRight />
        </button>
        {open && (
          <div className="matches">{options.map(({ skill, text }) => row(skill, text))}</div>
        )}
      </div>
    );
  };
  const filepicker = <FilePicker key={where} index={files.length + 1} onOpen={openFile} />;
  const searchResults = () => (
    <section>
      {sectionTitle(
        t.search,
        <span className="count" role="status">
          {results.length === 1 ? t.oneMatch : t.matchesCount(String(results.length))}
        </span>,
      )}
      {!results.length && !matchesTopic(query, t) && (
        <div className="blank">
          {t.noMatches}{" "}
          <button className="link" onClick={() => route("index")}>
            {t.index} <ArrowRight />
          </button>
        </div>
      )}
      {results.map((s) => row(s))}
      {matchesTopic(query, t) && (
        <button className="link" onClick={() => route("ideas")}>
          {t.otherStarts} <ArrowRight />
        </button>
      )}
    </section>
  );
  const showTitle = (id: View) => {
    if (id === "situations") choose(null);
    route(id);
    requestAnimationFrame(() => main.current?.scrollTo(0, 0));
  };
  function start(id: string) {
    const target = pick(id);
    if (target) {
      if (view === "ideas") jump("discover");
      select(target, "compare");
    } else route(id === "develop-my-thinking" ? "thinking" : "method");
  }
  function sheet() {
    trace(guides.sheetIndex);
    route("paths");
  }
  function method(s?: Skill) {
    const w = s && currentWork(s);
    const brief = s && w && (
      <>
        <label className="ch-prompt">
          <span>{t.methodPrompt}</span>
          <textarea
            rows={3}
            maxLength={textLimit}
            aria-label={t.methodPrompt}
            placeholder={t.methodHint}
            data-desk-field="steering"
            value={w.steering}
            onChange={(e) => update(s, { ...w, steering: e.currentTarget.value })}
          />
        </label>
        <div className="ch-tools method-tools">
          <button className="ch-btn ch-primary" onClick={() => go("use")}>
            {t.prepareBrief} <ArrowRight />
          </button>
        </div>
      </>
    );
    return (
      <Method brief={brief}>
        <button className="link project-example" onClick={sheet}>
          {t.guides.sheet} <ArrowRight />
        </button>
        {[
          "develop-an-instrument",
          "create-skill",
          "create-workflow",
          "software-prd",
          "data-app-spec",
        ].map((id) => {
          const entry = pick(id);
          return entry && row(entry);
        })}
      </Method>
    );
  }
  function show() {
    if (activeSearch) return searchResults();
    if (view === "thinking")
      return (
        <>
          {sectionTitle(caption)}
          <Staffing next={() => start("develop-a-method")} />
        </>
      );
    if (view === "method")
      return (
        <>
          {sectionTitle(caption)}
          {method()}
        </>
      );
    if (view === "ideas")
      return (
        <>
          <button className="link" onClick={() => start("engineer-the-environment")}>
            <ArrowLeft />
            {starts[2][1]}
          </button>
          <StartingPoints
            current={comparison.trial}
            onTry={(trial) => {
              setComparison(changeCase(comparison, trial));
              start("engineer-the-environment");
            }}
          />
        </>
      );
    if (view === "pins")
      return (
        <>
          {sectionTitle(t.pinnedSession)}
          {pinned.length ? (
            pinned.map((id) => row(entries.find((s) => s.id === id)!))
          ) : (
            <div className="blank">
              {t.pinHint}{" "}
              <button className="link" onClick={() => route("index")}>
                {t.find} <ArrowRight />
              </button>
            </div>
          )}
        </>
      );
    if (view === "matrix")
      return questions(t, question, ask, carry, route, main, select, update, currentWork);
    if (view === "index") return catalogue(t, guides, byName, sort, files, row);
    if (view === "situations")
      return (
        <>
          {sectionTitle(t.work)}
          <div className="problems">{situations.map((_, i) => example(i))}</div>
        </>
      );
    if (view === "paths") return project(t, guides, path, trace, row);
    if (view === "about")
      return (
        <>
          {sectionTitle(t.about)}
          <p>
            {libraryLabel} · {t.skillsCount(String(library.length))}
          </p>
          <p className="hint">{t.aboutText}</p>
          <details className="matrix-example">
            <summary>{t.licence(libraryLabel ?? t.library)}</summary>
            <pre className="ch-raw">{notice}</pre>
          </details>
          <button className="link" onClick={home}>
            {t.discover} <ArrowRight />
          </button>
        </>
      );
    return discover(t, guides, start, showTitle, trace, example, recent, row);
  }
  function questionOffer() {
    if (!offer || !question || (!skill && view === "matrix" && !activeSearch)) return null;
    return (
      <div className="offered">
        <Grid3X3 />
        <span>{question}</span>
        {skill && !activeSearch && (
          <button
            className="chip"
            disabled={
              [currentWork(skill).steering, question].filter(Boolean).join("\n\n").length >
              textLimit
            }
            onClick={() => {
              const w = currentWork(skill);
              update(skill, {
                ...w,
                steering: [w.steering, question].filter(Boolean).join("\n\n"),
              });
              carry(false);
              go("use");
            }}
          >
            {t.addToBrief}
          </button>
        )}
        <button className="icon-button" aria-label={t.removeQuestion} onClick={() => carry(false)}>
          <X />
        </button>
      </div>
    );
  }
  function reader(s: Skill) {
    const w = currentWork(s),
      name = s.method.name,
      prose = s.kind !== "file";
    const canTry =
      prose && (starts.some(([id]) => id === name) || name === "develop-an-instrument");
    const props = {
      skill: s,
      work: w,
      change: (next: SkillWork) => update(s, next),
      template: templateFor(s),
    };
    const related = prose
      ? (patterns[name] ??
        Array.from(
          new Set(
            [...s.method.files["SKILL.md"]!.matchAll(/\]\(\.\.\/([\w-]+)\/SKILL\.md/g)].map(
              (x) => x[1]!,
            ),
          ),
        ))
      : [];
    const links = related.flatMap((id) => pick(id) ?? []);
    const before = stack.at(-2);
    const buttons: [Page, string, typeof BookOpen][] = [
      ["read", t.read, BookOpen],
      ...(canTry
        ? [
            ["compare", name === "develop-a-method" ? t.practice : t.tryExample, FlaskConical] as [
              Page,
              string,
              typeof BookOpen,
            ],
          ]
        : []),
      ["adapt", t.editCopy, FilePenLine],
      ["use", t.brief, MessageSquareText],
    ];
    return (
      <>
        <div className="r-head back-line">
          <button className="link" onClick={back}>
            <ArrowLeft /> {before ? label(before.skill) : query.trim() ? t.search : caption}
          </button>
          <span className="mono">
            {s.kind === "library"
              ? s.method.source
              : s.kind === "file"
                ? t.localFile + " · " + s.method.description
                : t.originalDraft}
          </span>
        </div>
        <div className="ch-heading">
          <div className="r-head name-line">
            <h1>{label(s)}</h1>
            {bookmark(s)}
          </div>
          {prose && <p className="ch-lede">{captions.get(name) ?? s.method.description}</p>}
          <div className="ch-pages">
            {buttons.map(([k, t, Icon]) => (
              <button key={k} aria-pressed={page === k} onClick={() => go(k)}>
                <Icon />
                {t}
                {k === "adapt" && w.edit && <Check />}
              </button>
            ))}
          </div>
        </div>
        {page === "read" ? (
          <SkillReader
            {...props}
            follow={(target, fragment) => {
              if (target === "matrix") route("matrix");
              else {
                const other = pick(target);
                if (other) select(other, "read", fragment);
              }
            }}
          />
        ) : page === "adapt" ? (
          <SkillEditor {...props} />
        ) : page === "use" ? (
          <PrepareBrief {...props} />
        ) : name === "engineer-the-environment" ? (
          <>
            <button className="link" onClick={() => route("ideas")}>
              {t.otherStarts} <ArrowRight />
            </button>
            <Comparison work={comparison} set={setComparison} />
          </>
        ) : name === "develop-a-method" ? (
          method(s)
        ) : name === "develop-an-instrument" ? (
          <Spreadsheet />
        ) : (
          <Staffing next={() => start("develop-a-method")} />
        )}
        {prose && links.length > 0 && page === "read" && (
          <section className="related">
            <h2>{t.related}</h2>
            {links.map((entry) => row(entry))}
          </section>
        )}
      </>
    );
  }
  return (
    <div
      className={"ch-desk woven" + (standalone ? " ch-standalone" : "")}
      data-tone={dark ? "dark" : "light"}
    >
      <Toolbar
        dark={dark}
        toggle={toggle}
        standalone={standalone}
        view={view}
        finder={finder}
        query={query}
        focusSearch={() => setSearching(true)}
        updateSearch={(q) => {
          search(q);
          setSearching(true);
        }}
        submit={() => {
          if (results[0]) select(results[0]);
        }}
        clear={clear}
        filepicker={filepicker}
        pinned={pinned.length}
        activeSearch={activeSearch}
        showTitle={showTitle}
        home={home}
      />
      <SkillPane key={where} node={main} where={where}>
        <div className={"surface" + (skill && !activeSearch ? " reading" : "")}>
          {questionOffer()}
          {skill && !activeSearch ? reader(skill) : show()}
          <footer className="r-head">
            <button className="link" onClick={() => route("about")}>
              {libraryLabel} · {t.about}
            </button>
            {view !== "discover" || skill || activeSearch ? (
              <button className="link" onClick={home}>
                <Compass /> {t.discover}
              </button>
            ) : (
              <span>{t.skillsCount(String(collection.length))}</span>
            )}
          </footer>
        </div>
      </SkillPane>
    </div>
  );
}
