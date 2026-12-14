import { nameOf } from "@chirality/engine-ui";
import type { AgentSession, Selection } from "../agent";
import type { Basis, Destination, Item, Offer, Pair, Purpose, Subject } from "../../work/src/index";

export type Passage = { id: string; text: string };
export type Recipient = { destination: Destination; label: string };
export type CopyRecord = {
  original: Offer; recipient: Recipient; copy: string; duty: string; note: string;
  withdrawn: boolean; confirmed: boolean;
};

export const purposes: Record<Purpose, string> = {
  advice: "Ask for advice",
  suggestion: "Offer a suggestion",
  edit: "Request a change to the copy",
};

export function passages(pair: Pair, variation: string | null) {
  const lines = (prefix: string, text: string) =>
    text.split("\n").map((value, i) => ({ id: prefix + (i + 1), text: value })).filter(row => row.text.trim());
  return [
    ...lines(pair.left.id, pair.left.text),
    ...lines(pair.right.id, pair.right.text),
    ...lines("Relationship ", pair.relationship ?? ""),
    ...lines("Variation ", variation ?? ""),
  ];
}

export function selected(rows: Passage[], revision: number, filter: string, question: string): Basis {
  const subject: Item = {
    kind: "item", id: rows.map(row => row.id).join(","),
    text: [...rows.map(row => row.id + "  " + row.text), question.trim()].filter(Boolean).join("\n"),
  };
  return {
    subject, source: "Scratchpad", view: "Passages", revision: String(revision), filter,
    availability: "copy", ambiguity: rows.length ? null : "subject",
  };
}

export function passageText(subject: Subject) {
  if (subject.kind !== "item") throw Error("Expected a selection of passages");
  return subject.text;
}

/** Only the live session supplies the active identity. Keep names together with the IDs seen at selection. */
export function recipient(session: AgentSession, selection: Selection): Recipient | null {
  const view = session.state();
  if (view.phase !== "ready" || !selection?.thread) return null;
  const { project, thread } = selection;
  const { snapshot } = view.store.get().model!;
  const folder = snapshot.projects.find(p => p.id === project)!;
  const conversation = snapshot.threads.find(t => t.id === thread)!;
  return { destination: { project, thread }, label: folder.name + " / " + nameOf(conversation) };
}

export function message(purpose: Purpose, choice: Offer) {
  const lead = {
    advice: "Please advise on these passages.",
    suggestion: "Consider this suggestion.",
    edit: "Please revise only this copy.",
  }[purpose];
  return lead + " This is a saved copy. No live source is attached.\n\n" + passageText(choice.basis.subject);
}
