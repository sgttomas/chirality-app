import { english } from "./deskLanguage";

export const placements = english.placements;

export type Placement = keyof typeof placements;
export type Side = "a" | "b";

export type Case = {
  name: string;
  request: string;
  cue: string;
  a: Placement;
  b: Placement;
  question: string;
  counter: string;
  evidenceA: string;
  evidenceB: string;
  decision: string;
};

export const blank: Case = {
  name: "",
  request: "",
  cue: "",
  a: "absent",
  b: "brief",
  question: "",
  counter: "",
  evidenceA: "",
  evidenceB: "",
  decision: "",
};

export type Prompt = {
  kind: "message" | "file";
  title: string;
  text: string;
};

// Only these three inputs can contribute to text intended for a participant.
export function packet(current: Pick<Case, "request" | "cue" | Side>, side: Side): Prompt[] {
  const { request, cue } = current;
  const placement = current[side];
  const opening = placement === "brief" && cue.trim() ? request + "\n\n" + cue : request;
  const prompts: Prompt[] = [{ kind: "message", title: english.opening, text: opening }];
  if (placement === "file") prompts.push({ kind: "file", title: english.separateFile, text: cue });
  if (placement === "later")
    prompts.push({ kind: "message", title: english.placements.later, text: cue });
  return prompts;
}

export function ready(current: Case, side: Side) {
  return !!current.request.trim() && (current[side] === "absent" || !!current.cue.trim());
}

export function recorded(current: Case) {
  return !!(current.evidenceA || current.evidenceB || current.decision);
}

export function vary(current: Case): Case {
  return {
    ...current,
    name: current.name.trim() ? current.name.slice(0, 128) + " · variation" : "",
    evidenceA: "",
    evidenceB: "",
    decision: "",
  };
}

const schema = "chirality-encounter/1";
export const textLimit = 50_000;
export const maxCaseBytes = 3_200_000;

export function serialize(current: Case) {
  return JSON.stringify({ schema, trial: current }, null, 2) + "\n";
}

export function isBlank(current: Case) {
  return serialize(current) === serialize(blank);
}

const known = Object.keys(blank);
export function parseCase(source: string): Case {
  const input: unknown = JSON.parse(source);
  if (
    typeof input !== "object" ||
    !input ||
    Array.isArray(input) ||
    !("schema" in input) ||
    input.schema !== schema ||
    !("trial" in input) ||
    typeof input.trial !== "object" ||
    !input.trial ||
    Array.isArray(input.trial)
  )
    throw Error("Unknown comparison file");

  const value = input.trial as Record<string, unknown>;
  if (
    Object.keys(value).length !== known.length ||
    known.some(
      (key) =>
        !Object.hasOwn(value, key) ||
        typeof value[key] !== "string" ||
        value[key].length > textLimit,
    ) ||
    !Object.hasOwn(placements, String(value.a)) ||
    !Object.hasOwn(placements, String(value.b))
  )
    throw Error("Incomplete comparison file");
  return value as Case;
}

export function filename(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 52)
      .replace(/^-+|-+$/g, "") || "comparison"
  );
}
