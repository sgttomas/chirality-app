import { useLayoutEffect, type RefObject, type ReactNode } from "react";
const positions = new Map<string, number>();
type Cursor = {
  start: number;
  end: number;
  direction: "forward" | "backward" | "none";
  top: number;
};
const cursors = new Map<string, Cursor>();

// A replacement opened from another pane has no reading position of its own yet.
export function resetPane(where: string) {
  positions.delete(where);
  for (const key of cursors.keys()) {
    if (key.startsWith(where + "/")) cursors.delete(key);
  }
}

function rememberFields(pane: HTMLElement, where: string) {
  const fields = () =>
    Array.from(pane.querySelectorAll<HTMLTextAreaElement>("textarea[data-desk-field]"));
  const key = (el: HTMLTextAreaElement) => where + "/" + el.dataset.deskField;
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
export function SkillPane({
  where,
  node,
  children,
}: {
  where: string;
  node: RefObject<HTMLDivElement | null>;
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
    <div className="ch-content" ref={node} tabIndex={-1}>
      {children}
    </div>
  );
}
