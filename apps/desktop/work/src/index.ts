export type Item = Readonly<{ kind: "item"; id: string; text: string }>;
export type Pair = Readonly<{
  kind: "pair";
  id: string;
  left: Item;
  right: Item;
  relationship: string | null;
}>;
export type Subject = Item | Pair;

export type Basis = Readonly<{
  subject: Subject;
  source: string;
  revision: string;
  view: string;
  filter: string | null;
  availability: "copy" | "live" | "unavailable";
  ambiguity: "subject" | "basis" | null;
}>;

export type Destination = Readonly<{ project: string; thread: string }>;
export type Purpose = "advice" | "suggestion" | "edit";
/** Permission is evidence for this particular selection, purpose and destination. */
export type Use = Readonly<{
  purpose: Purpose;
  destination: Destination | "ambiguous" | null;
  permission: Purpose | null;
}>;

export type Offer = Readonly<{
  basis: Basis;
  origin: "indicated" | "inferred";
  use: Use | null;
}>;

export type Proposal = Readonly<{ offer: Offer; alternative: Subject }>;

function item({ id, text }: Item): Item {
  return Object.freeze({ kind: "item", id, text });
}

/** Only the relationship varies in a pair. An empty replacement withdraws it. */
export function vary(subject: Subject, replacement: string): Subject {
  return copySubject(subject, replacement);
}

function copySubject(subject: Subject, replacement?: string): Subject {
  switch (subject.kind) {
    case "item":
      return item({ ...subject, text: replacement ?? subject.text });
    case "pair":
      return Object.freeze({
        kind: "pair",
        id: subject.id,
        left: item(subject.left),
        right: item(subject.right),
        relationship: replacement === "" ? null : replacement ?? subject.relationship,
      });
  }
}

function snapshot(basis: Basis): Basis {
  const { subject, source, revision, view, filter, availability, ambiguity } = basis;
  return Object.freeze({ subject: copySubject(subject), source, revision, view, filter, availability, ambiguity });
}

function copyDestination(destination: Use["destination"]): Use["destination"] {
  switch (destination) {
    case null:
    case "ambiguous":
      return destination;
    default:
      return Object.freeze({ project: destination.project, thread: destination.thread });
  }
}

/** Choose the destination here. Active focus is observed separately at comparison. */
export function offer(basis: Basis, origin: Offer["origin"], chosen?: Use): Offer {
  const use = chosen && Object.freeze({
    purpose: chosen.purpose,
    destination: copyDestination(chosen.destination),
    permission: chosen.permission,
  });
  return Object.freeze({ basis: snapshot(basis), origin, use: use ?? null });
}

export function propose(pending: Offer, text: string): Proposal {
  return Object.freeze({ offer: pending, alternative: vary(pending.basis.subject, text) });
}

export function decline(proposal: Proposal, current: Basis) {
  return Object.freeze({ state: "declined", original: proposal.offer.basis, current: snapshot(current) });
}

/** Retention is local even when the work has changed. No destination or permission travels with the copy. */
export function keep(proposal: Proposal, current: Basis) {
  return Object.freeze({
    state: "kept",
    original: proposal.offer.basis,
    current: snapshot(current),
    copy: copySubject(proposal.alternative),
  });
}

type PauseReason = "ambiguous" | "source" | "changed" | "destination" | "purpose" | "permission";
export type Decision =
  | { readonly state: "pause"; readonly reason: PauseReason }
  | { readonly state: "local" }
  | { readonly state: "copy"; readonly purpose: Purpose; readonly destination: Destination };

function sameItem(a: Item, b: Item): boolean {
  return a.id === b.id && a.text === b.text;
}

function sameSubject(a: Subject, b: Subject): boolean {
  switch (a.kind) {
    case "item":
      return b.kind === "item" && sameItem(a, b);
    case "pair":
      return b.kind === "pair" && a.id === b.id && sameItem(a.left, b.left)
        && sameItem(a.right, b.right) && a.relationship === b.relationship;
  }
}

function identified(basis: Basis): boolean {
  const { subject, source, revision, view, ambiguity } = basis;
  if (ambiguity !== null || !source.trim() || !revision.trim() || !view.trim() || !subject.id.trim()) {
    return false;
  }
  switch (subject.kind) {
    case "item":
      return true;
    case "pair":
      return subject.left.id.trim() !== "" && subject.right.id.trim() !== "";
  }
}

function sameBasis(a: Basis, b: Basis): boolean {
  return a.source === b.source && a.revision === b.revision
    && a.view === b.view && a.filter === b.filter
    && a.availability === b.availability && sameSubject(a.subject, b.subject);
}

function check(pending: Offer, current: Basis, observed: Use | null): Decision {
  const { basis, use } = pending;
  if (!identified(basis) || !identified(current)) return { state: "pause", reason: "ambiguous" };
  if (basis.availability === "unavailable" || current.availability === "unavailable") {
    return { state: "pause", reason: "source" };
  }
  if (!sameBasis(basis, current)) return { state: "pause", reason: "changed" };
  if (use === null && observed === null) return { state: "local" };
  if (!use || !observed) return { state: "pause", reason: "destination" };
  const chosen = use.destination;
  const active = observed.destination;
  if (!chosen || chosen === "ambiguous" || !active || active === "ambiguous") {
    return { state: "pause", reason: "destination" };
  }
  if (!chosen.project.trim() || !chosen.thread.trim()
    || chosen.project !== active.project || chosen.thread !== active.thread) {
    return { state: "pause", reason: "destination" };
  }
  if (use.purpose !== observed.purpose) return { state: "pause", reason: "purpose" };
  if (use.permission !== use.purpose || observed.permission !== use.purpose) {
    return { state: "pause", reason: "permission" };
  }
  return { state: "copy", purpose: use.purpose, destination: chosen };
}

export function compare(
  pending: Offer,
  current: Basis,
  observed: Use | null = null,
  follow: "fixed" | "follow" = "fixed",
) {
  const now = snapshot(current);
  const selection = follow === "follow" && !sameBasis(pending.basis, now)
    ? { kind: "candidate", basis: now } as const
    : { kind: "original", basis: pending.basis } as const;
  return { pending, current: now, selection, decision: check(pending, now, observed) } as const;
}

/** Exercise an owner's conditional edit in memory. No request is issued or retried. */
export function simulateEffect(
  proposal: Proposal,
  current: Basis,
  observed: Use | null,
  owner: Readonly<{ enforcesAtEdit: boolean; reply: "applied" | "refused" | "lost" }>,
) {
  const decision = check(proposal.offer, current, observed);
  if (decision.state !== "copy" || decision.purpose !== "edit"
    || current.availability !== "live" || !owner.enforcesAtEdit) {
    return { effect: "none", decision } as const;
  }
  const { reply } = owner;
  const effect = reply === "lost" ? "unknown" : reply;
  return { effect, decision } as const;
}
