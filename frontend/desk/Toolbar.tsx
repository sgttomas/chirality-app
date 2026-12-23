import type { ReactNode, RefObject } from "react";
import {
  Bookmark,
  Compass,
  Grid3X3,
  LibraryBig,
  ListTree,
  Moon,
  Search,
  Sun,
  X,
} from "lucide-react";
import { useDeskText } from "./DeskText";
import { Wordmark } from "./Brand";
import { collection, framework } from "./discovery";

const views = [
  ["discover", Compass],
  ["paths", ListTree],
  ["matrix", Grid3X3],
  ["index", LibraryBig],
] as const;
export type View = (typeof views)[number][0] | "pins" | "about";

type Props = {
  standalone: boolean;
  panel?: boolean;
  view: View;
  finder: RefObject<HTMLInputElement | null>;
  query: string;
  focusSearch: () => void;
  updateSearch: (value: string) => void;
  submit: () => void;
  clear: () => void;
  filepicker: ReactNode;
  pinned: number;
  activeSearch: boolean;
  showTitle: (id: View) => void;
  home: () => void;
  dark: boolean;
  toggle: () => void;
};
export function Toolbar({
  standalone,
  panel = false,
  view,
  finder,
  query,
  focusSearch,
  updateSearch,
  submit,
  clear,
  filepicker,
  pinned,
  activeSearch,
  showTitle,
  home,
  dark,
  toggle,
}: Props) {
  const t = useDeskText();
  return (
    <div className="top-wrap">
      <div className="r-head mast">
        {standalone && (
          <button className="signature" onClick={home} aria-label={t.home}>
            <Wordmark />
            <span>{t.brand}</span>
            <em>{t.skills}</em>
          </button>
        )}
        <div className="lookup">
          <Search />
          <input
            ref={finder}
            type="search"
            value={query}
            placeholder={panel ? t.lookupPanel : t.lookup}
            aria-label={t.find}
            aria-keyshortcuts="/"
            onFocus={focusSearch}
            onKeyDown={(e) => {
              if (e.key === "Enter" && activeSearch && !e.nativeEvent.isComposing) {
                e.preventDefault();
                finder.current?.blur();
                submit();
              }
            }}
            onChange={(e) => {
              updateSearch(e.currentTarget.value);
            }}
          />
          {query ? (
            panel ? (
              <button
                type="button"
                className="ch-panel-clear"
                aria-label={t.clearSearch}
                onClick={clear}
              >
                {t.clearAction}
              </button>
            ) : (
              <button
                type="button"
                className="icon-button"
                aria-label={t.clearSearch}
                onClick={clear}
              >
                <X />
              </button>
            )
          ) : panel ? null : (
            <kbd>/</kbd>
          )}
        </div>
        {!panel && (
          <div className="utilities">
            {filepicker}
            <button
              className="icon-button"
              aria-label={t.pinned}
              title={t.pinnedSession}
              aria-pressed={view === "pins" && !activeSearch}
              onClick={() => showTitle("pins")}
            >
              <Bookmark fill={pinned ? "currentColor" : "none"} />
              {pinned || null}
            </button>
            <button className="icon-button" aria-label={dark ? t.light : t.dark} onClick={toggle}>
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        )}
      </div>
      <nav className="ways" aria-label={t.findSkills}>
        {(panel ? (["index", "discover", "paths", "matrix"] as const) : views.map(([id]) => id)).map(
          (id) => {
            const Icon = views.find(([v]) => v === id)![1];
            return (
              (id !== "matrix" || framework) && (
                <button
                  key={id}
                  aria-pressed={view === id && !activeSearch}
                  onClick={() => showTitle(id)}
                >
                  {!panel && <Icon />}
                  <span className="normal-name">{t[id]}</span>
                  {!panel && (
                    <span className="short-name">
                      {id === "index" ? t.indexShort : id === "paths" ? t.pathsShort : t[id]}
                    </span>
                  )}
                  {id === "index" && <span className="number">{collection.length}</span>}
                </button>
              )
            );
          },
        )}
        {panel && (
          <>
            <button
              type="button"
              aria-pressed={view === "pins" && !activeSearch}
              onClick={() => showTitle("pins")}
            >
              <span className="normal-name">
                {pinned ? t.pinnedShort(String(pinned)) : t.pinnedTab}
              </span>
            </button>
            <div className="utilities ch-panel-file">{filepicker}</div>
          </>
        )}
      </nav>
    </div>
  );
}
