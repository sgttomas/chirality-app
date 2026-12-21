import { useLayoutEffect, useRef, useState, type RefObject, type ReactNode } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  FilePenLine,
  FileText,
  FlaskConical,
  Layers,
  ListFilter,
  MessageSquareText,
  Search,
  X,
} from "lucide-react";
import { StartingPoints, matchesTopic } from "./StartingPoints";
import { changeCase, Comparison, type ComparisonWork } from "./Comparison";
import { FilePicker, PrepareBrief } from "./Handover";
import { SkillEditor, SkillReader } from "./SkillReader";
import { checking, type Case } from "./encounter";
import {
  library,
  libraryLabel,
  matches,
  notice,
  startWork,
  templateFor,
  workshop,
  type Skill,
  type SkillWork,
} from "./skills";
import { Wordmark } from "./Brand";
import "./desk.css";

type Desk = {
  selected: Skill;
  ideas: boolean;
  opened: Skill[];
  work: Record<string, SkillWork>;
  comparison: ComparisonWork;
  search: string;
};

function emptyDesk(): Desk {
  return {
    selected: workshop,
    ideas: false,
    opened: [],
    work: {},
    comparison: { trial: checking, observing: false, previous: null, showNotes: false },
    search: "",
  };
}

// Retain work during navigation in this window only. No route, file or browser storage writes.
const memory = new Map<boolean, Desk>();
const positions = new Map<string, number>();
type Cursor = {
  start: number;
  end: number;
  direction: "forward" | "backward" | "none";
  top: number;
};
const cursors = new Map<string, Cursor>();

function rememberFields(pane: HTMLElement, where: string) {
  const fields = () =>
    Array.from(pane.querySelectorAll<HTMLTextAreaElement>("textarea[aria-label]"));
  const key = (el: HTMLTextAreaElement) => where + "/" + el.getAttribute("aria-label");
  for (const el of fields()) {
    const saved = cursors.get(key(el));
    if (saved) {
      el.setSelectionRange(saved.start, saved.end, saved.direction);
      el.scrollTop = saved.top;
    }
  }
  return () => {
    for (const el of fields()) {
      cursors.set(key(el), {
        start: el.selectionStart,
        end: el.selectionEnd,
        direction: el.selectionDirection,
        top: el.scrollTop,
      });
    }
  };
}
// The pane is keyed so its layout cleanup reads the departing controls before DOM removal.
function SkillPane({
  where,
  node,
  drawer,
  children,
}: {
  where: string;
  node: RefObject<HTMLDivElement | null>;
  drawer: boolean;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    const pane = node.current;
    if (!pane) return;
    const saveFields = rememberFields(pane, where);
    pane.scrollTo({ top: positions.get(where) ?? 0 });
    return () => {
      saveFields();
      positions.set(where, pane.scrollTop);
    };
  }, [node, where]);
  return (
    <div className="ch-content" ref={node} tabIndex={-1} inert={drawer}>
      {children}
    </div>
  );
}

type Page = SkillWork["page"];

function Heading({ skill, work, go }: { skill: Skill; work: SkillWork; go: (page: Page) => void }) {
  const first = skill.kind === "workshop";
  const trying = work.page === "compare";
  return (
    <header className="ch-heading">
      <div className="ch-kicker">{first ? "Workshop" : skill.method.source}</div>
      <div className="ch-headline">
        <h1>{skill.label}</h1>
        {trying && (
          <button type="button" className="ch-btn ch-primary" onClick={() => go("use")}>
            Prepare a brief <ArrowRight aria-hidden />
          </button>
        )}
      </div>
      <p className="ch-lede">
        {first
          ? "Keep the request fixed. Vary one instruction and compare what changes."
          : skill.method.description}
      </p>
      <div className="ch-pages" role="group" aria-label="Skill view">
        {first && (
          <button type="button" aria-pressed={trying} onClick={() => go("compare")}>
            <FlaskConical aria-hidden /> Try it
          </button>
        )}
        <button type="button" aria-pressed={work.page === "read"} onClick={() => go("read")}>
          <BookOpen aria-hidden /> Read skill
        </button>
        <button type="button" aria-pressed={work.page === "adapt"} onClick={() => go("adapt")}>
          <FilePenLine aria-hidden /> Edit a copy
          {work.edit && <Check className="ch-edited" aria-hidden />}
        </button>
        {!trying && (
          <button type="button" aria-pressed={work.page === "use"} onClick={() => go("use")}>
            <MessageSquareText aria-hidden /> Brief
          </button>
        )}
      </div>
    </header>
  );
}

function SkillList({
  desk,
  pick,
  browse,
}: {
  desk: Desk;
  pick: (skill: Skill) => void;
  browse: () => void;
}) {
  const visible = (s: Skill) => matches(s, desk.search);
  const ideas = matchesTopic(desk.search);
  const files = desk.opened.filter(visible);
  const supplied = library.filter(visible);
  const row = (s: Skill) => {
    const Icon = s.kind === "workshop" ? FlaskConical : s.kind === "file" ? FileText : BookOpen;
    return (
      <button
        key={s.id}
        type="button"
        aria-current={!desk.ideas && desk.selected.id === s.id ? "page" : undefined}
        onClick={() => pick(s)}
      >
        <Icon aria-hidden />
        <span>{s.label}</span>
        {desk.work[s.id]?.edit && <FilePenLine className="ch-edited" aria-label="Edited copy" />}
      </button>
    );
  };
  return (
    <>
      {(visible(workshop) || ideas) && <h2>Workshop</h2>}
      {visible(workshop) && row(workshop)}
      {ideas && (
        <button type="button" aria-current={desk.ideas ? "page" : undefined} onClick={browse}>
          <Layers aria-hidden />
          <span>Other starting points</span>
        </button>
      )}
      {files.length > 0 && (
        <>
          <h2>Opened here</h2>
          {files.map(row)}
        </>
      )}
      {supplied.length > 0 && (
        <>
          <h2>{libraryLabel}</h2>
          {supplied.map(row)}
        </>
      )}
      {!visible(workshop) && !ideas && !files.length && !supplied.length && (
        <p className="ch-hint">No matching skills.</p>
      )}
    </>
  );
}

function StandaloneHeader() {
  const [about, setAbout] = useState(false);
  return (
    <>
      <div className="ch-brand">
        <Wordmark /> Chirality <span className="ch-section">Skills</span>
        <button
          className="ch-link"
          aria-expanded={about}
          type="button"
          onClick={() => setAbout(!about)}
        >
          {about ? "Close" : "About"}
        </button>
      </div>
      {about && (
        <div className="ch-about">
          <p>
            Save a copy before closing or reloading. Open a Markdown file to use it again. A package
            keeps its companions together. Saving a file does not install a skill.
          </p>
          <details>
            <summary>{libraryLabel} licence</summary>
            <pre>{notice}</pre>
          </details>
        </div>
      )}
    </>
  );
}

export function SkillDesk({ standalone = false }: { standalone?: boolean }) {
  const [desk, setDesk] = useState<Desk>(() => memory.get(standalone) ?? emptyDesk());
  const [drawer, setDrawer] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const finder = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const fromDrawer = useRef(false);
  const skill = desk.selected;
  const work = desk.work[skill.id] ?? startWork(skill);
  const template = templateFor(skill);
  const where =
    String(standalone) +
    "/" +
    (desk.ideas
      ? "ideas"
      : skill.id + "/" + work.page + (work.page === "read" ? "/" + work.file : ""));
  const lastView = useRef(where);
  const navKey = String(standalone) + "/nav";
  const change = (next: SkillWork) => {
    setDesk((prev) => ({ ...prev, work: { ...prev.work, [skill.id]: next } }));
  };
  const go = (page: Page) => {
    if (page === work.page) return;
    change({ ...work, page });
  };
  const choose = (selected: Skill) => {
    setDrawer(false);
    fromDrawer.current = drawer;
    setDesk((prev) => ({ ...prev, selected, ideas: false }));
  };
  const browse = () => {
    setDrawer(false);
    fromDrawer.current = drawer;
    setDesk((prev) => ({ ...prev, ideas: true }));
  };
  const tryCase = (next: Case) => {
    setDesk((prev) => ({
      ...prev,
      selected: workshop,
      ideas: false,
      comparison: changeCase(prev.comparison, next),
      work: {
        ...prev.work,
        [workshop.id]: { ...(prev.work[workshop.id] ?? startWork(workshop)), page: "compare" },
      },
    }));
  };
  const add = (opened: Skill) => {
    setDrawer(false);
    setDesk((prev) => ({
      ...prev,
      opened: [...prev.opened, opened],
      search: "",
      ideas: false,
      selected: prev.selected.id === skill.id ? opened : prev.selected,
    }));
  };
  const close = () => {
    setDrawer(false);
    menu.current?.focus({ preventScroll: true });
  };
  function filter(search: string) {
    if (list.current) list.current.scrollTop = 0;
    setDesk((prev) => ({ ...prev, search }));
  }

  useLayoutEffect(() => {
    memory.set(standalone, desk);
  }, [standalone, desk]);
  useLayoutEffect(() => {
    if (!drawer && (lastView.current !== where || fromDrawer.current)) {
      content.current?.focus({ preventScroll: true });
      fromDrawer.current = false;
    }
    lastView.current = where;
  }, [where, drawer]);
  useLayoutEffect(() => {
    const nav = list.current;
    if (nav && (drawer || nav.clientHeight)) nav.scrollTop = positions.get(navKey) ?? 0;
    return () => {
      if (nav && nav.clientHeight) positions.set(navKey, nav.scrollTop);
    };
  }, [navKey, drawer]);
  useLayoutEffect(() => {
    const box = content.current?.parentElement;
    if (!drawer || !box) return;
    finder.current?.focus();
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 850) setDrawer(false);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [drawer]);

  const props = { skill, template, work, change };
  return (
    <div className={"ch-desk" + (standalone ? " ch-standalone" : "")}>
      {standalone && <StandaloneHeader />}
      <div className="ch-layout">
        <button
          type="button"
          ref={menu}
          className="ch-menu ch-link"
          aria-expanded={drawer}
          onClick={() => setDrawer(true)}
        >
          <ListFilter aria-hidden /> Browse skills
        </button>
        {drawer && (
          <button
            className="ch-shade"
            tabIndex={-1}
            aria-label="Dismiss skill list"
            type="button"
            onClick={close}
          />
        )}
        <aside
          className={"ch-nav" + (drawer ? " ch-shown" : "")}
          aria-label="Skills"
          onKeyDown={(e) => {
            if (!drawer) return;
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              close();
            } else if (e.key === "Tab") {
              const last = e.currentTarget.querySelector<HTMLInputElement>('input[type="file"]');
              if (e.shiftKey && e.target === finder.current) {
                e.preventDefault();
                last?.focus();
              } else if (!e.shiftKey && e.target === last) {
                e.preventDefault();
                finder.current?.focus();
              }
            }
          }}
        >
          <div className="ch-find">
            <Search aria-hidden />
            <input
              type="search"
              ref={finder}
              aria-label="Find a skill"
              placeholder="Find a skill"
              value={desk.search}
              onChange={(e) => filter(e.currentTarget.value)}
            />
            {desk.search && (
              <button
                className="ch-link"
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  filter("");
                  finder.current?.focus();
                }}
              >
                <X aria-hidden />
              </button>
            )}
            <button
              className="ch-close ch-link"
              aria-label="Close list"
              type="button"
              onClick={close}
            >
              <ChevronLeft aria-hidden />
            </button>
          </div>
          <nav
            className="ch-navrows"
            aria-label="Available skills"
            ref={list}
            onScroll={(e) => {
              if (e.currentTarget.clientHeight) positions.set(navKey, e.currentTarget.scrollTop);
            }}
          >
            <SkillList desk={desk} pick={choose} browse={browse} />
          </nav>
          <FilePicker key={where} index={desk.opened.length + 1} onOpen={add} />
        </aside>
        <SkillPane key={where} where={where} node={content} drawer={drawer}>
          <div className="ch-inner">
            {desk.ideas ? (
              <StartingPoints current={desk.comparison.trial} onTry={tryCase} />
            ) : (
              <>
                <Heading skill={skill} work={work} go={go} />
                {work.page === "compare" ? (
                  <Comparison
                    work={desk.comparison}
                    set={(comparison) => setDesk((prev) => ({ ...prev, comparison }))}
                  />
                ) : work.page === "use" ? (
                  <PrepareBrief {...props} />
                ) : work.page === "adapt" ? (
                  <SkillEditor {...props} />
                ) : (
                  <SkillReader {...props} />
                )}
              </>
            )}
          </div>
        </SkillPane>
      </div>
    </div>
  );
}
