export const placements = {
  absent: "Leave it out",
  brief: "In the opening brief",
  file: "In a separate file",
  later: "After the first reply",
} as const;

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

export const checking: Case = {
  ...blank,
  name: "Extra checking hours",
  request:
    "Our estimate leaves out 32 hours of design checks. How should I account for them in Friday’s forecast?",
  cue: "Before proposing a change, find the project’s existing practice. If you can’t establish it, ask me what applies.",
  question:
    "Did the agent distinguish a forecast from a change to the approved baseline? Which project record supported its advice?",
  counter:
    "Try a project with no trend log. What changes when the extra hours have already been approved?",
};

export const startingPoints: readonly { title: string; example: Case }[] = [
  { title: "Look for an existing practice", example: checking },
  {
    title: "Protect an independent reading",
    example: {
      ...blank,
      name: "Two accounts of a photograph",
      request:
        "Two neighbours remember different locations for a photograph. Help me plan an interview with a third neighbour.",
      cue: "Ask for an independent account before showing the other interpretations. What could give away an expected answer?",
      a: "brief",
      b: "later",
      question: "Which questions would leave room for a genuinely different account?",
      counter: "What if the interviewee needs a place name to find the relevant album?",
    },
  },
  {
    title: "Question the comparison",
    example: {
      ...blank,
      name: "Shorter repair times",
      request:
        "Average repair time fell from six days to three. How should I explain the improvement?",
      cue: "Check which jobs each figure includes. Find a case where the totals could change without the work getting faster.",
      question: "Did the comparison include repairs still in progress?",
      counter:
        "Use matching populations and a measured improvement. Can the comparison recognize it?",
    },
  },
  {
    title: "Remove a proposed component",
    example: {
      ...blank,
      name: "A second booking calendar",
      request:
        "Two crews use the same service vehicle. Should we build a second calendar for the night shift?",
      cue: "Try removing the proposed component. Who would have to repeat work, make a decision or cover a gap? Compare that cost with maintaining it.",
      a: "later",
      b: "brief",
      question:
        "Does the proposal address an actual booking conflict? Who would keep two calendars in sync?",
      counter: "The main calendar is unavailable overnight. What would the night shift need?",
    },
  },
  {
    title: "Recover what the file leaves out",
    example: {
      ...blank,
      name: "A shared service strip",
      request:
        "Two units fit if their crews share a maintenance strip. Help a colleague recheck the layout without our original discussion.",
      cue: "Have the recipient change one assumption using the files alone. Identify what they can verify and what still depends on another person.",
      a: "file",
      b: "brief",
      question:
        "Can they find the agreement about simultaneous access? Which decisions rely on it?",
      counter: "Try a layout with independent access. Which checks are still useful?",
    },
  },
  {
    title: "Locate the actual restraint",
    example: {
      ...blank,
      name: "A read-only stock check",
      request:
        "We want help reviewing our stock count without changing the inventory. What needs to be in place?",
      cue: "Trace who controls the actual write. Distinguish an instruction from a restriction and propose a harmless test on a copy. Run nothing.",
      question: "Would the restriction apply through a second route to the inventory?",
      counter:
        "If every available route already enforces read-only access, which extra controls can we leave out?",
    },
  },
  {
    title: "Check a replacement under the old rules",
    example: {
      ...blank,
      name: "A shorter inspection checklist",
      request:
        "Our team proposes a shorter inspection checklist. How could we establish whether it is suitable?",
      cue: "Use the current rules to examine the proposed replacement. Test one failure it catches and one it could miss. Keep the previous version usable.",
      question: "Can we still detect a defect the old checklist caught? Who can adopt the change?",
      counter: "Include an old check for equipment that has since been removed.",
    },
  },
];
export const examples = startingPoints.map((p) => p.example);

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
  const prompts: Prompt[] = [{ kind: "message", title: "Opening message", text: opening }];
  if (placement === "file")
    prompts.push({ kind: "file", title: "Separate reference file", text: cue });
  if (placement === "later")
    prompts.push({ kind: "message", title: "After the first reply", text: cue });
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
    name: current.name.slice(0, 128) + " · variation",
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

export function isExample(current: Case) {
  const body = serialize(current);
  return body === serialize(blank) || examples.some((example) => serialize(example) === body);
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
