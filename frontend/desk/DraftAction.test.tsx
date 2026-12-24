import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { Comparison } from "./Comparison";
import { DraftAction, DraftContext, type DraftOffer } from "./DraftAction";
import { PrepareBrief } from "./Handover";
import { SkillReader } from "./SkillReader";
import { blank, type Case } from "./encounter";
import { assemble, entry, fromMarkdown, revise, startWork, templateFor, workshop } from "./skills";

// The supplied action can only see its text. Capture the separate clicks without a host or a provider.
function capture(content: ReactNode) {
  const commit = vi.fn<(text: string) => void>();
  const choices: (DraftOffer & { choose: () => void })[] = [];
  function Action(offer: DraftOffer) {
    const choose = () => commit(offer.text);
    choices.push({ ...offer, choose });
    return (
      <button type="button" onClick={choose}>
        Take to draft
      </button>
    );
  }
  renderToStaticMarkup(<DraftContext.Provider value={Action}>{content}</DraftContext.Provider>);
  expect(commit).not.toHaveBeenCalled();
  return { choices, commit };
}

const trial: Case = {
  ...blank,
  a: "file",
  b: "brief",
  request: "  Carry only this request.\n",
  cue: "A separate condition.",
  name: "Case only",
  question: "Expected answer",
  counter: "Private challenge",
  evidenceA: "First observation",
  evidenceB: "Second observation",
  decision: "Private decision",
};

function comparison(current: Case, observing = false) {
  return capture(
    <Comparison
      work={{ trial: current, previous: null, observing, showNotes: true }}
      set={vi.fn()}
    />,
  );
}

it("offers only individual messages and invokes only the chosen transfer", () => {
  const { choices, commit } = comparison(trial);
  expect(choices.map((c) => c.text)).toEqual([
    "  Carry only this request.\n",
    "  Carry only this request.\n\n\nA separate condition.",
  ]);
  choices[0]?.choose();
  expect(commit.mock.calls).toEqual([[trial.request]]);
  expect(comparison(trial, true).choices).toHaveLength(0);
  expect(comparison({ ...trial, request: "  " }).choices).toHaveLength(0);
});

it("excludes a reference file and treats a later reply as a distinct choice", () => {
  const single = comparison({ ...trial, b: "absent", cue: "Reference material only" });
  expect(single.choices.map((item) => item.text)).toEqual([trial.request, trial.request]);
  const later = comparison({ ...trial, b: "later" });
  expect(later.choices.map((item) => item.text)).toEqual([trial.request, trial.request, trial.cue]);
  later.choices[2]?.choose();
  expect(later.commit.mock.calls).toEqual([[trial.cue]]);
  expect(single.commit).not.toHaveBeenCalled();
});

it("exposes the exact selected brief and nothing for a discarded selection", () => {
  const template = templateFor(workshop);
  const edit = { ...template.initial, body: "My edited copy.\n" };
  const work = revise(
    { ...startWork(workshop), steering: "Only my steering", choice: "variation" },
    edit,
  );
  const props = { skill: workshop, template, change: vi.fn() };
  const selected = capture(<PrepareBrief {...props} work={work} />);
  expect(selected.choices.map((item) => item.text)).toEqual([
    "Only my steering\n\nUse the following instructions for this request.\n\n" +
      assemble(template, edit),
  ]);
  const missing = capture(
    <PrepareBrief {...props} work={{ ...work, edit: null, discarded: work.edit }} />,
  );
  expect(missing.choices).toHaveLength(0);
  const local = fromMarkdown("local.md", "# Local copy\n", 1);
  const localTemplate = templateFor(local);
  const localEdit = { name: "", body: "Loose edit.\n" };
  const localSelected = capture(
    <PrepareBrief
      skill={local}
      template={localTemplate}
      change={vi.fn()}
      work={revise(
        { ...startWork(local), steering: "Only my steering", choice: "variation" },
        localEdit,
      )}
    />,
  );
  expect(localSelected.choices.map((item) => item.text)).toEqual([
    "Only my steering\n\nUse the following instructions for this request.\n\nLoose edit.\n",
  ]);
  expect(localSelected.choices[0]?.brief).toBe(true);
  const reader = capture(
    <SkillReader
      skill={workshop}
      template={templateFor(workshop)}
      work={{ ...startWork(workshop), file: "execution.json" }}
      change={vi.fn()}
      follow={vi.fn()}
    />,
  );
  expect(reader.choices).toHaveLength(1);
  expect(reader.choices[0]?.text).toBe(workshop.method.files[entry]);
  expect(reader.choices[0]?.skill?.path).toBe("skills/" + workshop.method.name + "/" + entry);
  expect(capture(<DraftAction text={" \n "} />).choices).toHaveLength(0);
  expect(renderToStaticMarkup(<DraftAction text="Standalone" />)).toBe("");
});
