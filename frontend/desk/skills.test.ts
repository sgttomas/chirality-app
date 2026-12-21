import { expect, it } from "vite-plus/test";
import catalog from "./catalog.json";
import {
  assemble,
  brief,
  discard,
  draftName,
  entry,
  fromMarkdown,
  library,
  localVersion,
  maxEntryLength,
  packageFor,
  restore,
  revise,
  startWork,
  templateFor,
  workshop,
} from "./skills";

const reserved = new Set([catalog.draft.name, ...catalog.methods.map((m) => m.name)]);

it("keeps an edited Library entry distinct from every supplied method and the working draft", () => {
  for (const method of catalog.methods) {
    const base = localVersion(method);
    const name = method.name + "-local";
    const read = (text: string) => draftName(text, base, reserved);
    expect(base).toContain("Local draft · Based on Chirality " + method.source + " ·");
    expect(read(base)).toBe(name);
    expect(read(base.replace(name, "our-copy") + "\nA different method.")).toBe("our-copy");
    for (const other of reserved) expect(read(base.replace(name, other))).toBeUndefined();
    expect(
      read(base.replace(name, '"' + method.name + '"') + "\nname: spoof-local"),
    ).toBeUndefined();
    expect(
      read(
        base.replace("  chirality-status: local-draft", "") + "\n  chirality-status: local-draft",
      ),
    ).toBeUndefined();
    expect(read(base.replace("chirality-source-release:", "chirality-release:"))).toBeUndefined();
    expect(read(base.replace("chirality-source-commit:", "chirality-commit:"))).toBeUndefined();
    expect(
      read(
        base.replace(
          "Local draft · Based on Chirality " + method.source + " ·",
          "Chirality " + method.source + " · Adapted from",
        ),
      ),
    ).toBeUndefined();
    expect(read(base.replace("metadata:", "name: spoof-local\nmetadata:"))).toBeUndefined();
  }
});

it("uses the exact supplied entry or the exact assembled variation for every skill", () => {
  const steering = "  Show me one counterexample.\n";
  const start = steering + "\n\nUse the following instructions for this request.\n\n";
  for (const skill of [workshop, ...library]) {
    const template = templateFor(skill);
    expect(template.blocked).not.toBe(true);
    const work = { ...startWork(skill), steering, file: "execution.json" };
    expect(brief(skill, template, work)).toBe(start + skill.method.files[entry]);
    const edit = { ...template.initial, body: "New instructions.\n\nNo substitutions.\n" };
    const changed = revise(work, edit);
    expect(brief(skill, template, changed)).toBe(brief(skill, template, work));
    const selected = { ...changed, choice: "variation" as const };
    expect(brief(skill, template, selected)).toBe(start + assemble(template, edit));
    expect(brief(skill, template, { ...selected, steering: " \n" })).toBe("");
    expect(brief(skill, template, revise(selected, { ...edit, body: "  " }))).toBe("");
    const dropped = discard(selected);
    expect(dropped.edit).toBeNull();
    expect(brief(skill, template, dropped)).toBe("");
    const resumed = restore({ ...dropped, steering: "Later words" });
    expect(resumed.edit).toEqual(edit);
    expect(resumed.steering).toBe("Later words");
    expect(brief(skill, template, resumed)).toBe(
      "Later words\n\nUse the following instructions for this request.\n\n" +
        assemble(template, edit),
    );
    expect(restore(revise(dropped, { ...edit, body: "Even newer" })).edit?.body).toBe("Even newer");
  }
});

it("takes every supplied companion and execution condition unchanged while editing one entry", () => {
  expect(library).toHaveLength(21);
  for (const skill of library) {
    const { method } = skill;
    const before = JSON.stringify(method);
    const template = templateFor(skill);
    expect(assemble(template, template.initial)).toBe(localVersion(method));
    const edit = { name: "my-own-method", body: "# New title\n\nUse this variation." };
    const kit = packageFor(skill, template, edit);
    expect(kit?.files[entry]).toBe(assemble(template, edit));
    expect(kit?.files[entry]).toContain(
      "chirality-source-commit: 3d7f6794cc0c180bff71706fe55ca86e71c3edaa",
    );
    expect(kit?.files[entry]).toContain("/workflows/" + method.name + "/WORKFLOW.md");
    expect(kit?.files[entry]).not.toContain("\nallowed-tools:");
    expect(kit?.name).toBe(edit.name);
    expect(kit?.executable).toEqual(method.executable);
    expect(Object.keys(kit?.files ?? {})).toEqual(Object.keys(method.files));
    for (const [path, contents] of Object.entries(method.files)) {
      if (path !== entry) expect(kit?.files[path]).toBe(contents);
    }
    expect(packageFor(skill, template, null)).toBe(method);
    expect(JSON.stringify(method)).toBe(before);
    for (const name of [method.name, "../bad", "x--y", "x".repeat(65), "outside\nname: x", ""]) {
      expect(packageFor(skill, template, { ...edit, name })).toBeNull();
      expect(
        brief(skill, template, {
          ...startWork(skill),
          steering: "Check",
          choice: "variation",
          edit: { ...edit, name },
        }),
      ).toBe("");
    }
  }
});

it("distinguishes local namesakes and never infers resources or eligibility", () => {
  const supplied = library.find((s) => s.method.name === "reconciliation");
  if (!supplied) throw Error("Expected a reconciliation skill");
  const one = fromMarkdown("SKILL.md", "---\nname: reconciliation\n---\n# My version", 1);
  const two = fromMarkdown("SKILL.md", "---\nname: reconciliation\n---\n# Another", 2);
  const identical = fromMarkdown("SKILL.md", supplied.method.files[entry] ?? "", 3);
  const steering = "Only the selected method";
  expect(new Set([one.id, two.id, identical.id, supplied.id]).size).toBe(4);
  for (const skill of [one, two, identical]) {
    const template = templateFor(skill);
    expect(skill.kind).toBe("file");
    expect(Object.keys(skill.method.files)).toEqual([entry]);
    expect(brief(skill, template, { ...startWork(skill), steering })).toBe(
      steering +
        "\n\nUse the following instructions for this request.\n\n" +
        skill.method.files[entry],
    );
    expect(packageFor(skill, template, null)).toBeNull();
    expect(packageFor(skill, template, template.initial)).toBeNull();
  }
  expect(templateFor(identical).initial.name).toBe("reconciliation-local");
  expect(templateFor(one).prefix).toBe("");
  for (const [file, body] of [
    ["a.zip", "text"],
    ["a.md", ""],
    ["a.md", "\0"],
    ["a.md", "x".repeat(maxEntryLength + 1)],
  ] as const)
    expect(() => fromMarkdown(file, body, 1)).toThrow();
});

it("keeps incomplete source headers from becoming packaged adaptations", () => {
  const first = library[0];
  if (!first) throw Error("Expected a supplied method");
  const broken = { ...first, method: { ...first.method, files: { [entry]: "# Unattributed" } } };
  const template = templateFor(broken);
  expect(template.blocked).toBe(true);
  expect(packageFor(broken, template, null)).toBeNull();
  expect(packageFor(broken, template, { name: "test", body: "Text" })).toBeNull();
});

it("requires the actual edition's attribution immediately after its header, including on relabelled sources", () => {
  const first = library[0];
  if (!first) throw Error("Expected a library skill");
  const marker = "Chirality " + first.method.source + " · Adapted from ";
  const original = first.method.files[entry] ?? "";
  const source = "Library field edition";
  const replacement = "Chirality " + source + " · Adapted from ";
  const relabel = (text: string) => ({
    ...first,
    method: { ...first.method, source, files: { ...first.method.files, [entry]: text } },
  });
  for (const text of [
    original,
    original.replace(marker, ""),
    original.replace(marker, "Different credit ") + "\n" + replacement,
  ]) {
    const other = relabel(text);
    expect(localVersion(other.method)).toBe("");
    expect(templateFor(other).blocked).toBe(true);
  }
  const matching = relabel(original.replace(marker, replacement));
  const local = localVersion(matching.method);
  expect(local).toContain("\n---\n\nLocal draft · Based on Chirality " + source + " · ");
  expect(local).not.toContain(marker);
  expect(templateFor(matching).blocked).not.toBe(true);
  const path = original.match(/^  chirality-path: .*$/m)?.[0];
  if (path) {
    expect(local).toContain(path);
    expect(
      draftName(local.replace(path, "  chirality-path: other/WORKFLOW.md"), local, reserved),
    ).toBeUndefined();
  }
});
