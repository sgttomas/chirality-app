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
  Tags,
  X,
} from "lucide-react";
import { useDeskText } from "./DeskText";
import { Wordmark } from "./Brand";
import { collection, framework } from "./discovery";

const views = [
  ["discover", Compass],
  ["situations", Tags],
  ["paths", ListTree],
  ["matrix", Grid3X3],
  ["index", LibraryBig],
] as const;
export type View = (typeof views)[number][0] | "pins" | "about" | "thinking" | "method" | "ideas";

type Props = {
  standalone: boolean;
  view: View;
  finder: RefObject<HTMLInputElement | null>;
  query: string;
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
  view,
  finder,
  query,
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
            placeholder={t.lookup}
            aria-label={t.find}
            aria-keyshortcuts="/"
            onFocus={() => {
              if (query.trim()) updateSearch(query);
            }}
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
            <button
              type="button"
              className="icon-button"
              aria-label={t.clearSearch}
              onClick={clear}
            >
              <X />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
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
          <button
            className="icon-button"

            aria-label={dark ? t.light : t.dark}
            onClick={toggle}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </div>
      <nav className="ways" aria-label={t.findSkills}>
        {views.map(
          ([id, Icon]) =>
            (id !== "matrix" || framework) && (
              <button
                key={id}
                aria-pressed={view === id && !activeSearch}
                onClick={() => showTitle(id)}
              >
                <Icon />
                <span className="normal-name">{t[id]}</span>
                <span className="short-name">
                  {id === "index" ? t.indexShort : id === "paths" ? t.pathsShort : t[id]}
                </span>
                {id === "index" && <span className="number">{collection.length}</span>}
              </button>
            ),
        )}
      </nav>
    </div>
  );
}
