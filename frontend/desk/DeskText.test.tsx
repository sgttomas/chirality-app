import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import { Starter } from "./Explore";
import { Comparison } from "./Comparison";
import { DeskText } from "./DeskText";
import { DraftContext } from "./DraftAction";
import { PrepareBrief } from "./Handover";
import { english, type DeskLanguage } from "./deskLanguage";
import { blank, serialize } from "./encounter";
import { assemble, startWork, templateFor, workshop } from "./skills";

const translated: DeskLanguage = {
  ...english,
  request: "La même demande",
  opening: "Message initial",
  copySide: (side) => side + " · Copier",
  placements: { ...english.placements, file: "Dans un fichier" },
  steering: "Votre consigne",
};

function renderWithText(view: ReactNode, language?: DeskLanguage) {
  const offers: string[] = [];
  function Capture({ text }: { text: string }) {
    offers.push(text);
    return null;
  }
  const desk = language ? <DeskText.Provider value={language}>{view}</DeskText.Provider> : view;
  const html = renderToStaticMarkup(
    <DraftContext.Provider value={Capture}>{desk}</DraftContext.Provider>,
  );
  return { html, offers };
}

function unexpectedEdit() {
  throw Error("Rendering changed the desk");
}

it("keeps source placeholders literal in the standalone fallback", () => {
  const name = "Unit {B} <draft> $& · 日本語";
  expect(english.replaceWith(name)).toBe("Replace this case with " + name + "?");
  expect(english.licence(name)).toBe(name + " licence");
  expect(english.original(name)).toBe("Original · " + name);
  expect(english.copySide("A")).toBe("Copy A");
});

it("localizes controls without changing the case, reference boundary or offered text", () => {
  const trial = {
    ...blank,
    a: "file" as const,
    b: "brief" as const,
    request: "  A request.\n",
    cue: "One instruction.",
    question: "An answer key",
  };
  const saved = serialize(trial);
  const view = (
    <Comparison
      work={{ trial, observing: false, previous: null, showNotes: true }}
      set={unexpectedEdit}
    />
  );
  const before = renderWithText(view);
  const after = renderWithText(view, translated);
  expect(before.html).toContain('aria-label="The same request"');
  expect(after.html).toContain('aria-label="La même demande"');
  expect(after.html).toContain("Message initial");
  expect(after.html).toContain("A · Copier");
  expect(after.html).toContain("Dans un fichier");
  expect(after.offers).toEqual([trial.request, trial.request + "\n\n" + trial.cue]);
  expect(after.offers).toEqual(before.offers);
  expect(serialize(trial)).toBe(saved);
});

it("switches the steering label and leaves the selected variation byte-for-byte alone", () => {
  const body = "The same request\nDo not localize this text.\n";
  const template = templateFor(workshop);
  const edit = { ...template.initial, body };
  const work = {
    ...startWork(workshop),
    steering: "  A file.  ",
    choice: "variation" as const,
    edit,
  };
  const view = (
    <PrepareBrief work={work} skill={workshop} template={template} change={unexpectedEdit} />
  );
  const after = renderWithText(view, translated);
  expect(after.html).toContain('aria-label="Votre consigne"');
  expect(after.offers).toEqual([
    "  A file.  \n\nUse the following instructions for this request.\n\n" + assemble(template, edit),
  ]);
  expect(after.offers).toEqual(renderWithText(view).offers);
});

it("keeps a plain request starter separate from translations and implied instructions", () => {
  const before = renderWithText(
    <Starter
      storageKey="desk-text-method"
      prompt={english.methodPrompt}
      hint={english.methodHint}
      heading={english.chooseWay}
    >
      {null}
    </Starter>,
  );
  const localized = {
    ...translated,
    methodPrompt: "Que souhaitez-vous faire ?",
    copyRequest: "Copier la demande",
  };
  const after = renderWithText(
    <Starter
      storageKey="desk-text-method"
      prompt={localized.methodPrompt}
      hint={localized.methodHint}
      heading={localized.chooseWay}
    >
      {null}
    </Starter>,
    localized,
  );
  expect(before.html).toContain("What would you like to be able to do?");
  expect(after.html).toContain("Que souhaitez-vous faire ?");
  expect(after.html).toContain("Copier la demande");
  expect(before.offers).toEqual([]);
  expect(after.offers).toEqual([]);
});
