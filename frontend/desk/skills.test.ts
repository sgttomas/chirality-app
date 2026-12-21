import { expect, it } from "vite-plus/test";
import catalog from "./catalog.json";
import {
  assemble,
  brief,
  discard,
  entry,
  fromMarkdown,
  library,
  maxEntryLength,
  packageFor,
  restore,
  revise,
  startWork,
  templateFor,
  workshop,
} from "./skills";

const reserved = new Set([catalog.draft.name, ...catalog.methods.map((m) => m.name)]);

it("keeps the attribution of a separate draft independent of its editable instructions", () => {
  for (const skill of library) {
    const method = skill.method;
    const template = templateFor(skill);
    const edit = {
      name: "our-copy",
      body: "# New title\n\nmetadata:\n  chirality-origin: other\nname: spoof",
    };
    const text = assemble(template, edit);
    const prefix = text.split("\n---\n")[0]!;
    expect(prefix).toContain('name: "our-copy"');
    expect(prefix).toContain("chirality-status: local-draft");
    expect(prefix).toContain("chirality-origin: chirality-library:bundled:skill:" + method.name);
    expect(prefix).toContain("chirality-path: skills/" + method.name + "/SKILL.md");
    expect(prefix).not.toContain("spoof");
    expect(text.endsWith(edit.body)).toBe(true);
    expect(fromMarkdown("SKILL.md", text, 1).method.name).toBe("our-copy");
    for (const name of reserved) expect(packageFor(skill, template, { ...edit, name })).toBeNull();
    for (const bad of ["", "name: other", "a\nb", '"create-skill"', "----", "a".repeat(65)]) {
      expect(packageFor(skill, template, { ...edit, name: bad })).toBeNull();
    }
    const tampered = { ...template, prefix: template.prefix.replace("local-draft", "supplied") };
    expect(packageFor(skill, tampered, edit)).toBeNull();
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
    expect(assemble(template, template.initial)).toContain('name: "' + method.name + '-local"');
    const edit = { name: "my-own-method", body: "# New title\n\nUse this variation." };
    const kit = packageFor(skill, template, edit);
    expect(kit?.files[entry]).toBe(assemble(template, edit));
    expect(kit?.files[entry]).toContain(
      "chirality-commit: 4b6c5364934e9b32900acb94b1ef21788f958791",
    );
    expect(kit?.files[entry]).toContain("skills/" + method.name + "/SKILL.md");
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

it("refuses a relabelled source, a missing condition and a template from a namesake", () => {
  const first = library[0]!;
  const other = library[1]!;
  const { method } = first;
  for (const changed of [
    { ...method, source: "Other release" },
    { ...method, files: { [entry]: method.files[entry]! } },
    { ...method, draftHeader: "" },
    { ...method, origin: other.method.origin! },
  ]) {
    const skill = { ...first, method: changed };
    const template = templateFor(skill);
    expect(template.blocked).toBe(true);
    expect(packageFor(skill, template, null)).toBeNull();
  }
  const template = templateFor(first);
  expect(packageFor(other, template, template.initial)).toBeNull();
});
