import catalog from "./catalog.json";

export const entry = "SKILL.md";
export type Method = {
  name: string;
  description: string;
  source: string;
  executable?: readonly string[];
  files: Readonly<Record<string, string>>;
};

export type Skill = {
  id: string;
  kind: "workshop" | "library" | "file";
  label: string;
  method: Method;
};
export const workshop: Skill = {
  id: "workshop",
  kind: "workshop",
  label: catalog.draft.files[entry]?.match(/^# (.+)$/m)?.[1] ?? catalog.draft.name,
  method: catalog.draft,
};
export const library: readonly Skill[] = catalog.methods.map((method) => ({
  id: "library/" + method.name,
  kind: "library",
  label: method.name.replaceAll("-", " "),
  method,
}));
export const notice = catalog.notice;
export const libraryLabel = catalog.methods[0]?.source;
export const reserved = new Set([workshop.method.name, ...library.map((s) => s.method.name)]);
export const maxEntryLength = 500_000;

export function matches(skill: Skill, query: string) {
  return [skill.label, skill.method.name, skill.method.description].some((field) =>
    field.toLowerCase().includes(query.trim().toLowerCase()),
  );
}

export function fromMarkdown(filename: string, text: string, index: number): Skill {
  if (
    !/\.md$/i.test(filename) ||
    !text.trim() ||
    text.length > maxEntryLength ||
    text.includes("\0")
  )
    throw Error("Invalid Markdown");
  const header = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n/)?.[1];
  const name = header?.match(/^name:[ \t]*([a-z0-9-]{1,64})[ \t]*\r?$/m)?.[1];
  return {
    id: "file/" + index,
    kind: "file",
    label: (name?.replaceAll("-", " ") ?? filename) + " · " + index,
    method: {
      name: name ?? filename,
      description: filename,
      source: "Local file",
      files: { [entry]: text },
    },
  };
}

// The file remains local even when it is a byte-for-byte copy of a supplied entry.
// Recognising that entry only protects its attribution. Never attach resources by name.
function suppliedBasis(skill: Skill): Method | undefined {
  if (skill.kind === "library") return skill.method;
  if (skill.kind !== "file") return undefined;
  return library.find((s) => s.method.files[entry] === skill.method.files[entry])?.method;
}

export function localVersion(method: Method): string {
  const original = method.files[entry] ?? "";
  const supplied = "Chirality " + method.source + " · Adapted from ";
  const credit = "Local draft · Based on Chirality " + method.source + " · ";
  const end = original.indexOf("\n---\n\n", 4);
  const header = original.slice(0, end);
  const body = original.slice(end + 6);
  // Match at the boundary, never a quotation later in the instructions.
  if (
    end < 0 ||
    !method.source.trim() ||
    !body.startsWith(supplied) ||
    !header.startsWith("---\nname: " + method.name + "\n") ||
    !header.includes("\nmetadata:\n") ||
    !header.includes("\n  chirality-release: ") ||
    !header.includes("\n  chirality-commit: ")
  )
    return "";
  const local = header
    .replace(/^name: (.+)$/m, "name: $1-local")
    .replace(/^metadata:$/m, "metadata:\n  chirality-status: local-draft")
    .replace(/^  chirality-(release|commit):/gm, "  chirality-source-$1:");
  return local + "\n---\n\n" + credit + body.slice(supplied.length);
}

export function validName(name: string, names: ReadonlySet<string> = reserved) {
  return name.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) && !names.has(name);
}

// Only the local name may differ in a generated preamble.
export function draftName(text: string, template: string, names: ReadonlySet<string>) {
  const opening = /^---\nname: ([a-z0-9]+(?:-[a-z0-9]+)*)\n/;
  const name = opening.exec(text)?.[1];
  const start = template.search(/^# /m);
  const expected = template.slice(0, start).replace(opening, "");
  if (
    !name ||
    !validName(name, names) ||
    start < 0 ||
    !expected.includes("\nmetadata:\n  chirality-status: local-draft\n") ||
    !expected.includes("\n  chirality-source-release: ") ||
    !expected.includes("\n  chirality-source-commit: ") ||
    !expected.includes("\n---\n\nLocal draft · Based on Chirality ") ||
    !text.replace(opening, "").startsWith(expected)
  )
    return undefined;
  return name;
}

export type Edit = { name: string; body: string };
export type Template = { prefix: string; initial: Edit; blocked?: boolean };

// Keep generated metadata, provenance and execution conditions out of the body editor.
export function templateFor(skill: Skill): Template {
  const basis = suppliedBasis(skill);
  if (!basis) return { prefix: "", initial: { name: "", body: skill.method.files[entry] ?? "" } };
  const local = localVersion(basis);
  const start = local.search(/^# /m);
  const name = basis.name + "-local";
  if (draftName(local, local, reserved) !== name)
    return { prefix: "", initial: { name: "", body: "" }, blocked: true };
  return { prefix: local.slice(0, start), initial: { name, body: local.slice(start) } };
}

export function assemble(template: Template, edit: Edit) {
  if (!template.prefix) return edit.body;
  return template.prefix.replace(/^name: .+$/m, () => "name: " + edit.name) + edit.body;
}

export type SkillWork = {
  page: "compare" | "read" | "adapt" | "use";
  file: string;
  fragment: string | null;
  source: boolean;
  beside: boolean;
  edit: Edit | null;
  discarded: Edit | null;
  choice: "original" | "variation";
  steering: string;
};

export function startWork(skill: Skill): SkillWork {
  return {
    page: skill.kind === "workshop" ? "compare" : "read",
    file: entry,
    fragment: null,
    source: skill.kind === "file",
    beside: false,
    edit: null,
    discarded: null,
    choice: "original",
    steering: "",
  };
}

export function revise(work: SkillWork, edit: Edit): SkillWork {
  return { ...work, edit, discarded: null };
}

export function discard(work: SkillWork): SkillWork {
  return work.edit ? { ...work, discarded: work.edit, edit: null } : work;
}

export function restore(work: SkillWork): SkillWork {
  return work.discarded ? revise(work, work.discarded) : work;
}

export function canUse(template: Template, edit: Edit) {
  return (
    !template.blocked &&
    !!edit.body.trim() &&
    !edit.body.includes("\0") &&
    (!template.prefix || validName(edit.name)) &&
    assemble(template, edit).length <= maxEntryLength
  );
}

// A missing or invalid selected draft never falls back to the supplied text.
export function brief(skill: Skill, template: Template, work: SkillWork): string {
  if (!work.steering.trim()) return "";
  const text =
    work.choice === "variation"
      ? work.edit && canUse(template, work.edit)
        ? assemble(template, work.edit)
        : ""
      : (skill.method.files[entry] ?? "");
  return text.trim()
    ? work.steering + "\n\nUse the following instructions for this request.\n\n" + text
    : "";
}

export function packageFor(skill: Skill, template: Template, edit: Edit | null): Method | null {
  if (skill.kind !== "library" || template.blocked) return null;
  if (!edit) return skill.method;
  if (!template.prefix || !canUse(template, edit)) return null;
  return {
    ...skill.method,
    name: edit.name,
    files: { ...skill.method.files, [entry]: assemble(template, edit) },
  };
}
