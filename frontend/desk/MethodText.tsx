import { useEffect, useRef, type ReactNode } from "react";

import { library } from "./skills";
// Only follow an exact supplied entry or a known resource in this edition.
// Its full Markdown remains available separately, including every outbound reference.
type Reader = {
  raw: string;
  follow: (target: string, fragment?: string) => void;
  fragment: string | null;
  files: Readonly<Record<string, string>>;
  open: (path: string, fragment?: string) => void;
};

export const headingSlug = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, "")
    .replaceAll(" ", "-");

export function MethodText({ raw, files, open, follow, fragment }: Reader) {
  const target = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    target.current?.scrollIntoView({ block: "center" });
  }, [fragment]);
  function words(line: string) {
    const children: ReactNode[] = [];
    let from = 0;
    for (const part of line.matchAll(
      /\[([^\]\n]+)\]\(([^)\s]+)\)|`([^`\n]+)`|\*\*([^*\n]+)\*\*/g,
    )) {
      children.push(line.slice(from, part.index));
      const [full, label, ref, code, bold] = part;
      if (ref && label) {
        const [path, fragment] = ref.replace(/^\.\//, "").split("#", 2);
        const other = library.find((s) => path === "../" + s.method.name + "/SKILL.md");
        const cross =
          path === "../create-skill/resources/framework-matrix.md" &&
          library.some(
            (s) =>
              s.method.name === "create-skill" && s.method.files["resources/framework-matrix.md"],
          )
            ? "matrix"
            : other?.method.name;
        children.push(
          cross ? (
            <button
              key={part.index}
              type="button"
              className="ch-ref"
              onClick={() => follow(cross, fragment)}
            >
              {label}
            </button>
          ) : path && Object.hasOwn(files, path) ? (
            <button
              type="button"
              className="ch-ref"
              key={part.index}
              onClick={() => open(path, fragment)}
            >
              {label}
            </button>
          ) : (
            label
          ),
        );
      } else if (code) children.push(<code key={part.index}>{code}</code>);
      else if (bold) children.push(<strong key={part.index}>{bold}</strong>);
      from = part.index + full.length;
    }
    children.push(line.slice(from));
    return children;
  }
  const blocks: ReactNode[] = [];
  const lines = raw.split(/\r?\n/);
  let content: string[] = [];
  let fence = "";
  const flush = (line: number) => {
    if (!content.length) return;
    const literal = !!fence || content[0]?.startsWith("|");
    blocks.push(
      literal ? (
        <pre key={"pre" + line}>{content.join("\n")}</pre>
      ) : (
        <p key={"p" + line}>{words(content.join(" "))}</p>
      ),
    );
    content = [];
  };
  for (const [n, line] of lines.entries()) {
    if (fence) {
      if (line.startsWith(fence)) {
        flush(n);
        fence = "";
      } else content.push(line);
      continue;
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(line)?.[1];
    if (!line.trim() || heading || /^(?:```|~~~)/.test(line)) {
      flush(n);
      if (heading) {
        const linked = fragment && headingSlug(heading) === fragment;
        blocks.push(
          <h3 key={"h" + n} ref={linked ? target : null}>
            {linked ? <mark>{words(heading)}</mark> : words(heading)}
          </h3>,
        );
      } else if (line.trim()) fence = line.slice(0, 3);
    } else {
      if (/^(?:[-*]|\d+\.)\s/.test(line)) flush(n);
      content.push(line);
    }
  }
  flush(lines.length);
  return <article className="ch-article">{blocks}</article>;
}
