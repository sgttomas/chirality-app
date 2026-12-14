import { describe, expect, it } from "vitest";
import {
  compare, decline, keep, offer, propose, simulateEffect, vary,
  type Basis, type Item, type Pair, type Subject, type Use,
} from "../src/index";

const windowPhoto: Item = { kind: "item", id: "window", text: "A hand reaches out of a window." };
const birdPhoto: Item = { kind: "item", id: "bird", text: "A hand scatters seed." };
const spread: Pair = {
  kind: "pair", id: "spread", left: windowPhoto, right: birdPhoto,
  relationship: "The hands almost meet.",
};

function basis(subject: Subject): Basis {
  return {
    subject, source: "book", revision: "7", view: "pages", filter: "selected",
    availability: "copy", ambiguity: null,
  };
}

const destination = { project: "album", thread: "captions" };
const advice: Use = { purpose: "advice", destination, permission: "advice" };
const edit: Use = { purpose: "edit", destination, permission: "edit" };

it("lets a person try and revise a caption without a conversation", () => {
  const original = basis(windowPhoto);
  const pending = offer(original, "indicated");
  expect(pending.use).toBeNull();
  expect(compare(pending, original).decision).toEqual({ state: "local" });
  const draft = propose(pending, "The window at dawn.");
  const current = basis({ ...windowPhoto, text: "An open window." });
  expect(decline(draft, current)).toEqual({ state: "declined", original, current });
  const kept = keep(draft, current);
  expect(vary(kept.copy, "")).toEqual({ ...windowPhoto, text: "" });
  expect(kept).toEqual({ state: "kept", original, current, copy: { ...windowPhoto, text: "The window at dawn." } });
  expect(kept.copy).not.toBe(draft.alternative);
  expect(draft.alternative).toEqual({ ...windowPhoto, text: "The window at dawn." });
  expect(original.subject).toEqual(windowPhoto);
  expect(current.subject).toEqual({ ...windowPhoto, text: "An open window." });
});

it("tries the reverse order, then conditions and withdraws just the relationship", () => {
  const reversed = { ...spread, left: birdPhoto, right: windowPhoto };
  const original = basis(reversed);
  const pending = offer(original, "indicated");
  expect(compare(pending, basis(spread)).decision).toEqual({ state: "pause", reason: "changed" });
  const variation = propose(pending, "The hands move apart.");
  const edited = { ...birdPhoto, text: "An open palm holds seed." };
  const current = basis({ ...reversed, left: edited });
  expect(variation.alternative).toEqual({ ...reversed, relationship: "The hands move apart." });
  expect(decline(variation, current)).toEqual({ state: "declined", original, current });

  const other = propose(pending, "The hands mirror each other.");
  const kept = keep(other, current);
  const conditioned = vary(kept.copy, "The hands mirror each other only in silhouette.");
  const withdrawn = vary(conditioned, "");
  expect(withdrawn).toEqual({ ...reversed, relationship: null });
  expect(conditioned).toEqual({ ...reversed, relationship: "The hands mirror each other only in silhouette." });
  expect(kept.copy).toEqual({ ...reversed, relationship: "The hands mirror each other." });
  expect(kept.original).toEqual(basis({ ...spread, left: birdPhoto, right: windowPhoto }));
  expect(kept.current).toEqual(basis({ ...spread, left: edited, right: windowPhoto }));
  expect(variation.alternative).toEqual({ ...reversed, relationship: "The hands move apart." });
  expect(spread.left).toEqual(windowPhoto);
  expect(spread.right).toEqual(birdPhoto);
});

it("captures values even when the caller reuses mutable source and focus records", () => {
  const left = { ...windowPhoto };
  const right = { ...birdPhoto };
  const address = { ...destination };
  const source = { ...basis({ ...spread, left, right }) };
  const choice = { ...advice, destination: address };
  const pending = offer(source, "indicated", choice);
  const draft = propose(pending, "Across the binding.");
  expect(Object.isFrozen(pending)).toBe(true);
  expect(Object.isFrozen(pending.basis)).toBe(true);
  left.text = "New caption";
  right.id = "other";
  address.thread = "unrelated";
  choice.permission = null;
  source.revision = "8";
  const kept = keep(draft, source);
  const declined = decline(draft, source);
  left.text = "Another caption";
  expect(pending).toEqual({ basis: basis(spread), origin: "indicated", use: advice });
  expect(kept.copy).toEqual({ ...spread, relationship: "Across the binding." });
  expect(kept.current).toEqual({
    ...basis({ ...spread, left: { ...windowPhoto, text: "New caption" }, right }), revision: "8",
  });
  expect(declined.current).toEqual(kept.current);
  expect(compare(pending, source, choice).decision).toEqual({ state: "pause", reason: "changed" });
});

describe.each([
  { subject: windowPhoto, later: birdPhoto, changed: { ...windowPhoto, text: "A child waves." } },
  { subject: spread, later: { ...spread, right: { ...birdPhoto, id: "next" } },
    changed: { ...spread, right: { ...birdPhoto, text: "A hand catches rain." } } },
])("$subject.kind selection", ({ subject, later, changed }) => {
  const original = basis(subject);
  const pending = offer(original, "indicated", advice);

  it("distinguishes how the subject was found from permission to use it", () => {
    const unapproved = { ...advice, permission: null };
    for (const origin of ["indicated", "inferred"] as const) {
      const candidate = offer(original, origin, unapproved);
      expect(candidate).toEqual({ basis: original, origin, use: unapproved });
      expect(compare(candidate, original, unapproved).decision).toEqual({ state: "pause", reason: "permission" });
      expect(compare(candidate, original, advice).decision).toEqual({ state: "pause", reason: "permission" });
    }
  });

  it("shows a new candidate only on request and never redirects the pending proposal", () => {
    const next = basis(later);
    const proposal = propose(pending, "Another reading");
    const fixed = compare(pending, next, advice);
    const followed = compare(pending, next, advice, "follow");
    expect(fixed.selection).toEqual({ kind: "original", basis: original });
    expect(followed.selection).toEqual({ kind: "candidate", basis: next });
    for (const result of [fixed, followed]) {
      expect(result.decision).toEqual({ state: "pause", reason: "changed" });
      expect(result.pending).toEqual({ basis: original, origin: "indicated", use: advice });
      expect(result.current).toEqual(next);
      expect(proposal.offer).toBe(result.pending);
    }
    const fresh = offer(next, "indicated", advice);
    expect(compare(fresh, next, advice, "follow").selection).toEqual({ kind: "original", basis: next });
    expect(compare(fresh, next, advice).decision).toEqual({ state: "copy", purpose: "advice", destination });
    expect(compare(pending, next, advice).selection).toEqual(fixed.selection);
  });

  it.each([
    ["lookalike", { subject: { ...subject, id: "another" } }],
    ["contributing text", { subject: changed }],
    ["subject kind", { subject: subject.kind === "item" ? spread : windowPhoto }],
    ["source", { source: "another book" }],
    ["revision", { revision: "8" }],
    ["filter", { filter: null }],
    ["view", { view: "contact sheet" }],
    ["copy replaced by a live source", { availability: "live" }],
  ] as const)("pauses for a change in %s alone", (_, change) => {
    const current = { ...original, ...change };
    expect(compare(pending, current, advice).decision).toEqual({ state: "pause", reason: "changed" });
  });

  it("requires an unambiguous available source at both ends", () => {
    for (const ambiguity of ["subject", "basis"] as const) {
      const uncertain = { ...original, ambiguity };
      const pause = { state: "pause", reason: "ambiguous" };
      expect(compare(pending, uncertain, advice).decision).toEqual(pause);
      expect(compare(offer(uncertain, "indicated", advice), original, advice).decision).toEqual(pause);
    }
    const closed: Basis = { ...original, availability: "unavailable" };
    expect(compare(pending, closed, advice).decision).toEqual({ state: "pause", reason: "source" });
    expect(compare(offer(closed, "indicated", advice), original, advice).decision)
      .toEqual({ state: "pause", reason: "source" });
  });

  it("cannot confirm identity by matching empty identifiers", () => {
    for (const incomplete of [
      { ...original, source: "" }, { ...original, revision: " " }, { ...original, view: "" },
      { ...original, subject: { ...subject, id: "" } },
    ]) {
      expect(compare(offer(incomplete, "indicated", advice), incomplete, advice).decision)
        .toEqual({ state: "pause", reason: "ambiguous" });
    }
    for (const incomplete of [{ ...destination, project: "" }, { ...destination, thread: " " }]) {
      const use = { ...advice, destination: incomplete };
      expect(compare(offer(original, "indicated", use), original, use).decision)
        .toEqual({ state: "pause", reason: "destination" });
    }
  });

  it("requires the chosen project and thread independently of the observed focus", () => {
    const pause = { state: "pause", reason: "destination" };
    for (const target of [
      { ...destination, project: "other" }, { ...destination, thread: "other" }, null, "ambiguous",
    ] as const) {
      const other = { ...advice, destination: target };
      expect(compare(pending, original, other).decision).toEqual(pause);
      expect(compare(offer(original, "indicated", other), original, advice).decision).toEqual(pause);
    }
    expect(compare(pending, original).decision).toEqual(pause);
    expect(compare(offer(original, "indicated"), original, advice).decision).toEqual(pause);
  });

  it("offers only a copy for the agreed purpose and pauses on revocation", () => {
    const copy = { state: "copy", purpose: "advice", destination };
    expect(compare(pending, basis({ ...subject }), { ...advice }).decision).toEqual(copy);
    expect(compare(pending, original, { ...advice, purpose: "edit" }).decision)
      .toEqual({ state: "pause", reason: "purpose" });
    for (const permission of [null, "suggestion"] as const) {
      expect(compare(pending, original, { ...advice, permission }).decision)
        .toEqual({ state: "pause", reason: "permission" });
    }
    expect(keep(propose(pending, "Try this"), original).copy).toEqual(vary(subject, "Try this"));
    expect(offer(original, "indicated").use).toBeNull();
  });

  it("checks the actual inputs and permission again at the simulated edit", () => {
    const live: Basis = { ...original, availability: "live" };
    const draft = propose(offer(live, "indicated", edit), "Try this");
    let replies = 0;
    const owner = {
      enforcesAtEdit: true,
      get reply() {
        replies += 1;
        return "applied" as const;
      },
    };
    const copy = { state: "copy", purpose: "edit", destination };
    expect(compare(draft.offer, live, edit).decision).toEqual(copy);
    expect(simulateEffect(draft, live, { ...edit, permission: null }, owner))
      .toEqual({ effect: "none", decision: { state: "pause", reason: "permission" } });
    expect(simulateEffect(draft, { ...live, subject: changed }, edit, owner))
      .toEqual({ effect: "none", decision: { state: "pause", reason: "changed" } });
    expect(simulateEffect(draft, live, edit, { enforcesAtEdit: false, reply: "applied" }))
      .toEqual({ effect: "none", decision: copy });
    const saved = propose(offer(original, "indicated", edit), "Try this");
    expect(simulateEffect(saved, original, edit, owner)).toEqual({ effect: "none", decision: copy });
    const question = propose(offer(live, "indicated", advice), "Try this");
    expect(simulateEffect(question, live, advice, owner).effect).toBe("none");
    expect(replies).toBe(0);
    expect(simulateEffect(draft, live, edit, owner)).toEqual({ effect: "applied", decision: copy });
    expect(replies).toBe(1);
    for (const [reply, effect] of [["refused", "refused"], ["lost", "unknown"]] as const) {
      const outcome = {
        enforcesAtEdit: true,
        get reply() {
          replies += 1;
          return reply;
        },
      };
      const before = replies;
      expect(simulateEffect(draft, live, edit, outcome)).toEqual({ effect, decision: copy });
      expect(replies - before).toBe(1);
      expect(live).toEqual({ ...basis(subject), availability: "live" });
      expect(offer(live, "indicated").use).toBeNull();
    }
  });
});

it("checks each account and the stated relationship independently", () => {
  const pending = offer(basis(spread), "indicated", advice);
  for (const subject of [
    { ...spread, left: { ...windowPhoto, id: "" } },
    { ...spread, right: { ...birdPhoto, id: "" } },
  ]) {
    expect(compare(pending, basis(subject), advice).decision).toEqual({ state: "pause", reason: "ambiguous" });
  }
  for (const subject of [
    { ...spread, left: { ...windowPhoto, id: "similar" } },
    { ...spread, left: { ...windowPhoto, text: "A closed window." } },
    { ...spread, right: { ...birdPhoto, id: "similar" } },
    { ...spread, relationship: null },
  ]) {
    expect(compare(pending, basis(subject), advice).decision).toEqual({ state: "pause", reason: "changed" });
  }
});
