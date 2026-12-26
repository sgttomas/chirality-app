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
  Compass,
  FilePenLine,
  FlaskConical,
  Grid3X3,
  MessageSquareText,
  X,
} from "lucide-react";
import { Toolbar, type View } from "./Toolbar";
import { resetPane, SkillPane } from "./Pane";
import { PrepareBrief, FilePicker } from "./Handover";
import { SkillReader, SkillEditor } from "./SkillReader";
import { Comparison, type ComparisonWork } from "./Comparison";
import { blank, textLimit } from "./encounter";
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
import { available, collection, label, pick, searchSkills } from "./discovery";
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
  "conduct-independent-review": ["bounded-reconciliation", "audit-scope-closure", "exercise-the-system"],
};

export type DeskRequest = { kind: "search" } | { kind: "read"; name: string };

export function SkillDesk({
  standalone = false,
  panel = false,
  request,
  onHandled,
}: {
  standalone?: boolean;
  panel?: boolean;
  request?: DeskRequest | undefined;
  onHandled?: (() => void) | undefined;
}) {
  const t = useDeskText();
  const [dark, toggle] = useDeskTheme(standalone);
  const guides = available(t.guides);
  const { subjects } = guides;
  const [view, jump] = useDeskState<View>(
    panel ? "panelView" : "view",
    panel ? "index" : "discover",
  );
  const [stack, move] = useDeskState<Trail[]>(panel ? "panelStack" : "stack", []);
  const [query, search] = useDeskState(panel ? "panelQuery" : "query", "");
  const [searching, setSearching] = useDeskState(panel ? "panelSearching" : "searching", false);
  const [pinned, pin] = useDeskState<string[]>("pinned", []);
  const [recent, track] = useDeskState<Skill[]>("recent", []);
  const [files, load] = useDeskState<Skill[]>("files", []);
  const [work, edit] = useDeskState<Record<string, SkillWork>>("work", {});
  const [comparison, setComparison] = useDeskState<ComparisonWork>("comparison", {
    trial: blank,
    observing: false,
    previous: null,
    showNotes: false,
  });
  const [path, trace] = useDeskState("path", 0);
  const [byName, sort] = useDeskState("byName", false);
  const [question, ask] = useDeskState("question", "");
  const [offer, carry] = useDeskState("offer", false);

  const desk = useRef<HTMLDivElement>(null);
  const finder = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const entries = [...collection, ...files];
  const searchOutcome = searching
    ? searchSkills(query, entries, guides)
    : { kind: "none" as const, skills: [] };
  const results = searchOutcome.skills;
  const last = stack.at(-1);
  const skill = last?.skill;
  const activeSearch = searching && !!query.trim();
  const page = last?.page ?? "read";
  const readerKey = (s: Skill, mode: Page) =>
    s.id + "/" + mode + "/" + (mode === "read" ? work[s.id]?.file ?? "SKILL.md" : "");
  const viewKey = view === "paths" ? view + path : view;
  const where = activeSearch ? "search/" : skill ? readerKey(skill, page) : viewKey + "/";
  const caption = view === "pins" ? t.pinned : t[view];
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
    route(panel ? "index" : "discover");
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
    home();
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
    if (!request) return;
    onHandled?.();
    if (request.kind === "read") {
      const supplied = pick(request.name);
      if (supplied) select(supplied);
      return;
    }
    jump("index");
    move([]);
    setSearching(false);
    search("");
    const view = desk.current?.ownerDocument.defaultView ?? window;
    view.requestAnimationFrame(() => finder.current?.focus({ preventScroll: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);
  useEffect(() => {
    if (panel && !skill) finder.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel]);
  useEffect(() => {
    const doc = desk.current?.ownerDocument ?? document;
    if (!activeSearch && doc.activeElement !== finder.current)
      main.current?.focus({ preventScroll: true });
    if (main.current && activeSearch) main.current.scrollTop = 0;
  }, [where, activeSearch, query]);
  useEffect(() => {
    const doc = desk.current?.ownerDocument ?? document;
    const win = doc.defaultView ?? window;
    const isElementNode = (target: EventTarget | null): target is Element =>
      target !== null && "nodeType" in target && (target as Node).nodeType === 1;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !isElementNode(e.target)) return;
      if (e.target !== doc.body && !e.target.closest(".ch-desk")) return;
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
        } else if (!input && (stack.length || view !== (panel ? "index" : "discover"))) {
          e.preventDefault();
          back();
        }
      }
    };
    win.addEventListener("keydown", onKey);
    return () => win.removeEventListener("keydown", onKey);
  });
  const bookmark = (s: Skill) => {
    const saved = pinned.includes(s.id);
    const title = saved ? t.unpin(label(s)) : t.pin(label(s));
    if (panel) {
      return (
        <button
          type="button"
          className="ch-btn"
          aria-pressed={saved}
          aria-label={title}
          onClick={() =>
            pin((prev) => (saved ? prev.filter((id) => id !== s.id) : [...prev, s.id]))
          }
        >
          <Bookmark aria-hidden fill={saved ? "currentColor" : "none"} />
          {saved ? t.pinnedAction : t.pinAction}
        </button>
      );
    }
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
        : (hint ?? subjects.get(s)?.caption ?? s.method.description);
    return (
      <div className="method-row" key={s.id}>
        <button type="button" className="result" onClick={() => select(s)}>
          {no !== undefined ? <span className="num">{String(no + 1).padStart(2, "0")}</span> : null}
          <span>
            <strong>
              {label(s)}
              {currentWork(s).edit && <FilePenLine aria-hidden />}
            </strong>
            <small>{source}</small>
          </span>
        </button>
        {!panel && (
          <>
            {bookmark(s)}
            <button
              className="chip"
              aria-label={t.prepareFor(label(s))}
              onClick={() => select(s, "use")}
            >
              {t.brief} <ArrowUpRight />
            </button>
          </>
        )}
      </div>
    );
  };
  const filepicker = (
    <FilePicker key={where} index={files.length + 1} onOpen={openFile} panel={panel} />
  );
  const searchResults = () => (
    <section>
      {sectionTitle(
        searchOutcome.kind === "closest" ? t.guides.closestMatches : t.search,
        <span className="count" role="status">
          {results.length === 1 ? t.oneMatch : t.matchesCount(String(results.length))}
        </span>,
      )}
      {!results.length && (
        <div className="blank">
          {t.noMatches}{" "}
          <button className="link" onClick={() => route("index")}>
            {t.index} <ArrowRight />
          </button>
        </div>
      )}
      {results.map((s) => row(s))}
    </section>
  );
  const showTitle = (id: View) => {
    route(id);
    requestAnimationFrame(() => main.current?.scrollTo(0, 0));
  };
  function start(target: Skill) {
    select(target, target.method.name === "engineer-the-environment" ? "compare" : "read");
  }
  function show() {
    if (activeSearch) return searchResults();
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
    const workshop = pick("engineer-the-environment");
    return discover(t, guides, start, showTitle, trace, recent, row, workshop && {
      work: comparison,
      set: (next) => {
        resetPane(readerKey(workshop, "compare"));
        setComparison(next);
        start(workshop);
      },
    });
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
    const canCompare = prose && name === "engineer-the-environment";
    const props = {
      skill: s,
      work: w,
      change: (next: SkillWork) => update(s, next),
      template: templateFor(s),
      panel,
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
      ...(canCompare
        ? [["compare", t.compare, FlaskConical] as [Page, string, typeof BookOpen]]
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
              : t.localFile + " · " + s.method.description}
          </span>
        </div>
        <div className="ch-heading">
          <div className="r-head name-line">
            <h1>{label(s)}</h1>
            {bookmark(s)}
          </div>
          {prose && <p className="ch-lede">{subjects.get(s)?.caption ?? s.method.description}</p>}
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
        ) : (
          <Comparison work={comparison} set={setComparison} />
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
      ref={desk}
      className={
        "ch-desk woven" + (standalone ? " ch-standalone" : "") + (panel ? " ch-panel" : "")
      }
      data-tone={dark ? "dark" : "light"}
    >
      <Toolbar
        dark={dark}
        toggle={toggle}
        standalone={standalone}
        panel={panel}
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
