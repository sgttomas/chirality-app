import { expect, it } from "vite-plus/test";
import {
  blank,
  filename,
  isBlank,
  packet,
  parseCase,
  placements,
  ready,
  recorded,
  serialize,
  textLimit,
  vary,
  type Case,
  type Placement,
} from "./encounter";

const notes = {
  name: "Trial identity",
  question: "Expected answer",
  counter: "Another interpretation",
  evidenceA: "Recorded A",
  evidenceB: "Recorded B",
  decision: "What we agreed",
};
const inquiry: Case = {
  ...blank,
  ...notes,
  request: "  First line\nSecond line  ",
  cue: "Rule\n",
  a: "absent",
  b: "brief",
};

it("separates a message, a later message and a reference file without carrying the case", () => {
  const expected: Record<Placement, ["message" | "file", string][]> = {
    absent: [["message", inquiry.request]],
    brief: [["message", "  First line\nSecond line  \n\nRule\n"]],
    file: [
      ["message", inquiry.request],
      ["file", "Rule\n"],
    ],
    later: [
      ["message", inquiry.request],
      ["message", "Rule\n"],
    ],
  };
  for (const side of ["a", "b"] as const) {
    for (const where of Object.keys(placements) as Placement[]) {
      const prompts = packet({ ...inquiry, [side]: where }, side);
      expect(prompts.map(({ kind, text }) => [kind, text])).toEqual(expected[where]);
      for (const hidden of Object.values(notes))
        expect(JSON.stringify(prompts)).not.toContain(hidden);
    }
  }
});

it("requires the request and only the instruction needed for that side", () => {
  expect(ready({ ...inquiry, request: " \n " }, "a")).toBe(false);
  expect(ready({ ...inquiry, cue: "" }, "a")).toBe(true);
  for (const b of ["brief", "later", "file"] as const)
    expect(ready({ ...inquiry, cue: " ", b }, "b")).toBe(false);
});

it("reopens the actual comparison separately from its portable messages", () => {
  for (const current of [blank, inquiry]) {
    const reopened = parseCase(serialize(current));
    expect(reopened).toEqual(current);
    expect(reopened).not.toBe(current);
  }
  expect(isBlank(blank)).toBe(true);
  expect(isBlank({ ...blank, question: "Changed privately" })).toBe(false);
  expect(isBlank(inquiry)).toBe(false);
  expect(recorded(inquiry)).toBe(true);
  const next = vary(inquiry);
  expect(recorded(next)).toBe(false);
  expect(next.name).toBe("Trial identity · variation");
  expect(vary(blank).name).toBe("");
  expect(next.question).toBe(notes.question);
  expect(next.counter).toBe(notes.counter);
  expect(packet(next, "a")).toEqual(packet(inquiry, "a"));
  expect(inquiry.evidenceA).toBe(notes.evidenceA);
  expect(inquiry.decision).toBe(notes.decision);
});

it("refuses shifted shapes and unknown placements instead of offering a different message", () => {
  const bad = (trial: unknown) => JSON.stringify({ schema: "chirality-encounter/1", trial });
  for (const json of [
    "",
    "{}",
    "null",
    bad(null),
    bad([]),
    bad({}),
    JSON.stringify({ schema: "unrelated", trial: inquiry }),
    bad({ ...inquiry, more: "x" }),
    bad({ ...inquiry, decision: undefined }),
    bad({ ...inquiry, cue: 24 }),
    bad({ ...inquiry, a: "constructor" }),
    bad({ ...inquiry, b: "__proto__" }),
    bad({ ...inquiry, request: "x".repeat(textLimit + 1) }),
  ])
    expect(() => parseCase(json)).toThrow();
  expect(filename("../../a package?.json")).toBe("a-package-json");
});
