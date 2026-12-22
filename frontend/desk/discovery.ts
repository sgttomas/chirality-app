import { library, workshop, type Skill } from "./skills";
import type { DeskLanguage } from "./deskLanguage";

export const collection = [workshop, ...library];
const byName = new Map(collection.map((s) => [s.method.name, s]));
export const pick = (id: string) => byName.get(id);

type Guides = DeskLanguage["guides"];
// Never bind an invitation, related entry or path to an opened namesake.
export function available(guides: Guides) {
  const withSkills = (items: Guides["situations"]) =>
    items.flatMap(([title, hint, choices]) => {
      const options = choices.flatMap(([id, text]) => {
        const skill = pick(id);
        return skill ? [{ skill, text }] : [];
      });
      return options.length ? [{ title, hint, options }] : [];
    });
  const grouped: { heading: string; skills: Skill[] }[] = [];
  const captions = new Map<string, string>();
  for (const [group, name, caption] of guides.subjects) {
    if (group) grouped.push({ heading: group, skills: [] });
    const s = pick(name);
    if (s) {
      grouped.at(-1)!.skills.push(s);
      captions.set(name, caption);
    }
  }
  const paths = withSkills(guides.paths);
  return {
    sheetIndex: paths.findIndex((p) => p.title === guides.sheet),
    grouped: grouped.filter((g) => g.skills.length),
    other: collection.filter((s) => !captions.has(s.method.name)),
    captions,
    situations: withSkills(guides.situations),
    paths,
  };
}
export type Discovery = ReturnType<typeof available>;

export const nameOf = (n: string) =>
  (
    {
      "software-prd": "Software PRD",
      "prepare-sources-and-dbm": "Prepare sources and DBM",
      "software-decomp": "Software decomposition",
      "project-decomp": "Project decomposition",
      "data-app-spec": "Data app specification",
      "data-app-build": "Data app build",
      "construct-local-work-graph": "Construct a local work graph",
      "audit-scope-closure": "Audit scope closure",
    } as Record<string, string>
  )[n] ?? n[0]!.toUpperCase() + n.slice(1).replaceAll("-", " ");
export const label = (s: Skill) => (s.kind === "file" ? s.label : nameOf(s.method.name));

export const matrixPath = "resources/framework-matrix.md";
export function parseFramework(text?: string) {
  if (!text) return;
  const [guide, examples] = text.split(/^## Examples\s*$/m);
  const rows = guide!
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((row) =>
      row
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim()),
    );
  if (rows.length !== 6 || rows.some((r) => r.length !== 4)) return;
  const matrix = rows
    .slice(2)
    .map(([p, ...questions]) => [p!.replaceAll("**", ""), ...questions] as [string, ...string[]]);
  return { planes: rows[0]!.slice(1), matrix, examples: examples?.trim() };
}
export const matrixSource = pick("create-skill");
export const framework = parseFramework(matrixSource?.method.files[matrixPath]);

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function find(
  query: string,
  items: readonly Skill[],
  { situations, paths, captions }: Discovery,
) {
  const q = normalize(query);
  if (!q) return [];
  const words = q
    .split(" ")
    .filter((w) => !["a", "the", "and", "my", "i", "in", "to", "an", "is", "for"].includes(w));
  return items
    .map((s) => {
      const n = s.method.name;
      const title = normalize(label(s)),
        id = normalize(n);
      const examples =
        s.kind !== "file"
          ? [...situations, ...paths]
              .filter(({ options }) => options.some(({ skill }) => skill === s))
              .map(({ title, hint }) => title + " " + hint)
              .join(" ")
          : "";
      const summary = normalize(
        [id, title, s.method.description, s.kind !== "file" ? captions.get(n) : ""].join(" "),
      );
      const all = summary + " " + normalize(examples);
      const score =
        title === q || id === q
          ? 1
          : title.includes(q) || id.includes(q)
            ? 2
            : summary.includes(q)
              ? 3
              : words.length && words.every((w) => summary.includes(w))
                ? 4
                : words.length && words.every((w) => all.includes(w))
                  ? 5
                  : 0;
      return { s, score };
    })
    .filter((o) => o.score > 0)
    .sort((a, b) => a.score - b.score || label(a.s).localeCompare(label(b.s)))
    .map((o) => o.s);
}
