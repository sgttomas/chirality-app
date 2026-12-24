import { available, collection, find, framework, parseFramework, pick, searchSkills } from "./discovery";
import { english } from "./deskLanguage";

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
} from "./skills";

const reserved = new Set(catalog.methods.map((m) => m.name));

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
  for (const skill of library) {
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
  expect(library).toHaveLength(32);
  for (const skill of library) {
    const { method } = skill;
    const before = JSON.stringify(method);
    const template = templateFor(skill);
    expect(assemble(template, template.initial)).toContain('name: "' + method.name + '-local"');
    const edit = { name: "my-own-method", body: "# New title\n\nUse this variation." };
    const kit = packageFor(skill, template, edit);
    expect(kit?.files[entry]).toBe(assemble(template, edit));
    expect(kit?.files[entry]).toContain(
      "chirality-commit: f07ba047d05c061531b3fb4cf20a43d592a39fdc",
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

it("keeps every supplied entry reachable by exact name, independently of discovery suggestions", () => {
  const guides = available(english.guides);
  const shown = [...guides.grouped.flatMap((group) => group.skills), ...guides.other];
  expect(guides.other).toEqual([]);
  expect(shown.map((s) => s.id).sort()).toEqual(collection.map((s) => s.id).sort());
  expect(guides.paths.map(({ title }) => title)).toContain("Make it in a spreadsheet");
  expect(guides.starts.map(({ skill }) => skill.method.name)).toEqual([
    "develop-my-thinking",
    "develop-a-method",
    "engineer-the-environment",
  ]);
  for (const skill of collection) {
    const id = skill.method.name;
    for (const query of [id, id.replaceAll("-", " ")]) {
      expect(find(query, collection, guides)[0]).toBe(skill);
    }
  }
  for (const word of ["Excel", "workbook", "spreadsheet"]) {
    expect(find(word, collection, guides)).toContain(pick("develop-an-instrument"));
  }
  const file = fromMarkdown("file.md", "---\nname: project-setup\n---\nMy own copy", 1);
  const selected = find("project-setup", [file, ...collection], guides);
  expect(selected).toContain(file);
  expect(selected).toContain(pick("project-setup"));
  expect(pick("project-setup")?.kind).toBe("library");
  expect(find("Excel", [file], guides)).toEqual([]);
});

it("matches purpose words on supplied skills without assigning them to opened namesakes", () => {
  const guides = available(english.guides);
  for (const [query, name] of [
    ["EXCEL", "develop-an-instrument"],
    ["Excel formulas", "analysis-binding"],
    ["estimate", "question-the-comparison"],
    ["worksheet handover", "develop-an-instrument"],
    ["automation", "create-workflow"],
    ["stale-report", "exercise-the-system"],
    ["workbook handoff", "develop-an-instrument"],
    ["recalculate formulas", "develop-an-instrument"],
    ["compare totals", "question-the-comparison"],
    ["resume after interruption", "create-workflow"],
    ["outdated inputs", "exercise-the-system"],
    ["trace spreadsheet assumptions", "analysis-binding"],
  ] as const) {
    const skill = pick(name)!;
    const copy = fromMarkdown("notes.md", "---\nname: " + name + "\n---\nLocal", 1);
    const matches = find(query, [copy, ...collection], guides);
    expect(matches).toContain(skill);
    expect(matches).not.toContain(copy);
  }
  expect(find("excel", collection, guides)[0]).toBe(pick("develop-an-instrument"));
  expect(find("estimate", collection, guides)[0]).toBe(pick("question-the-comparison"));
});

it("finds the supplied method from its own starting point or project step", () => {
  const guides = available(english.guides);
  const steps = guides.paths.flatMap((path) => path.options);
  for (const { skill, text } of [...guides.starts, ...steps]) {
    const name = skill.method.name;
    const copy = fromMarkdown("notes.md", "---\nname: " + name + "\n---\n# Local", 1);
    const matches = find(text, [copy, ...collection], guides);
    expect(matches[0], text).toBe(skill);
    expect(matches).not.toContain(copy);
  }
  expect(find("promised result", collection, guides)).toEqual([pick("exercise-the-system")]);
  expect(find("promised res", collection, guides)).toEqual([pick("exercise-the-system")]);
  expect(find("in the", collection, guides)).toEqual([]);
  expect(find("change desktop theme", collection, guides)).toEqual([]);
});

it("uses the current guide language without carrying a previous translation into search", () => {
  const [first, ...others] = english.guides.starts;
  const guides = available({
    ...english.guides,
    starts: [[first[0], "Approfondir ma réflexion", "Modifier une hypothèse."], ...others],
    paths: [
      [
        "Calcul",
        "Deux questions",
        [
          ["develop-an-instrument", "Construire le classeur."],
          ["analysis-binding", "Vérifier les hypothèses."],
          ["develop-a-method", "計算式はどの入力と前提に依存していますか？"],
        ],
      ],
    ],
  });
  expect(find("approfondir ma réflexion", collection, guides)).toEqual([pick(first[0])]);
  expect(find("réflexion", collection, guides)).toEqual([pick(first[0])]);
  expect(find("Modifier une hypothèse", collection, guides)).toEqual([pick(first[0])]);
  expect(find("VÉRIFIER LES HYPOTHÈSES", collection, guides)).toEqual([pick("analysis-binding")]);
  expect(find("Vérifier les hypothèses".normalize("NFD"), collection, guides)).toEqual([
    pick("analysis-binding"),
  ]);
  expect(find("入力と前提", collection, guides)).toEqual([pick("develop-a-method")]);
  expect(find("Vérifier les hypothèses", collection, available(english.guides))).toEqual([]);
});

it("falls back to closest matches with word forms and ignores weak words alone", () => {
  const guides = available(english.guides);
  // Exact hits stay exact and preserve their existing result set.
  const exact = searchSkills("promised result", collection, guides);
  expect(exact.kind).toBe("exact");
  expect(exact.skills).toEqual([pick("exercise-the-system")]);

  // Closest matches cap at 5 and handle morphological variants and everyday phrases.
  for (const [query, expected] of [
    ["compare options", "question-the-comparison"],
    ["apples to apples", "question-the-comparison"],
    ["not comparing the same thing", "question-the-comparison"],
    ["option A or option B", "question-the-comparison"],
    ["review a teammate's calculation", "conduct-independent-review"],
    ["build an excel sizing sheet", "develop-an-instrument"],
    ["find silent defaults in code", "discover-what-you-decided-for-me"],
    ["write requirements for new product", "software-prd"],
    ["check approved amendment is done", "audit-scope-closure"],
    ["comparison of estimates", "question-the-comparison"],
    ["automate multi-step approval", "create-workflow"],
    ["specify interactive dashboard", "data-app-spec"],
  ] as const) {
    const outcome = searchSkills(query, collection, guides);
    expect(outcome.kind, query).not.toBe("none");
    expect(outcome.skills.length, query).toBeGreaterThan(0);
    expect(outcome.skills.length, query).toBeLessThanOrEqual(5);
    expect(
      outcome.skills.slice(0, 3).map((s) => s.method.name),
      query,
    ).toContain(expected);
  }

  // Weak words alone and unrelated topics must return nothing.
  for (const noise of [
    "change desktop theme",
    "make a sandwich",
    "change a thing fast",
    "use something better",
    "pump",
    "deploy container to production cluster",
    "optimize slow postgres query",
    "rebase branch and resolve conflicts",
    "fix dark mode toggle bug",
  ]) {
    const outcome = searchSkills(noise, collection, guides);
    expect(outcome, noise).toEqual({ kind: "none", skills: [] });
  }

  // Closest-match mode isolates local opened files from Library keywords.
  const copy = fromMarkdown("local.md", "---\nname: question-the-comparison\n---\nLocal", 1);
  const isolated = searchSkills("vendor bids versus quotes", [copy, ...collection], guides);
  expect(isolated.kind).toBe("closest");
  expect(isolated.skills.map((s) => s.method.name)).toContain("question-the-comparison");
  expect(isolated.skills).not.toContain(copy);

  // French inflection and unspaced CJK closest matches still work.
  const [first, ...others] = english.guides.starts;
  const intlGuides = available({
    ...english.guides,
    starts: [[first[0], "Approfondir ma réflexion", "Modifier une hypothèse."], ...others],
    paths: [
      [
        "Calcul",
        "Deux questions",
        [["develop-a-method", "計算式はどの入力と前提に依存していますか？"]],
      ],
    ],
  });
  expect(searchSkills("Vérifier l'hypothèse", collection, intlGuides).skills).toContain(
    pick(first[0]),
  );
  expect(searchSkills("入力と前提を比較", collection, intlGuides).skills).toContain(
    pick("develop-a-method"),
  );
});

it("keeps base exact search results and order across single words and unspaced phrases", () => {
  const guides = available(english.guides);
  for (const [query, expected] of [
    ["numbers", ["exercise-the-system"]],
    ["double", ["question-the-comparison"]],
    ["match", ["question-the-comparison"]],
    ["analysis", ["analysis-binding", "software-prd"]],
    ["Excel", ["develop-an-instrument", "analysis-binding"]],
    ["change desktop theme", []],
  ] as const) {
    const outcome = searchSkills(query, collection, guides);
    expect(outcome.kind, query).toBe(expected.length ? "exact" : "none");
    expect(outcome.skills.map((skill) => skill.method.name), query).toEqual(expected);
  }
  const jpGuides = available({
    ...english.guides,
    paths: [
      [
        "試験",
        "説明",
        [
          ["develop-a-method", "計算式はどの入力と前提に依存していますか？"],
          ["develop-my-thinking", "影響を与える入力と前提は何ですか？"],
          ["conduct-independent-review", "すべての入力と前提を確認してください"],
        ],
      ],
    ],
  });
  const outcome = searchSkills("入力と前提", collection, jpGuides);
  expect(outcome.kind).toBe("exact");
  expect(outcome.skills.map((s) => s.method.name)).toEqual([
    "conduct-independent-review",
    "develop-a-method",
    "develop-my-thinking",
  ]);
});

it("takes all twelve questions from the given matrix without assigning a skill to a cell", () => {
  expect(framework?.planes).toHaveLength(3);
  expect(framework?.matrix).toHaveLength(4);
  const rows = [
    "| | A | B | C |",
    "|---|---|---|---|",
    ...[1, 2, 3, 4].map((i) => "| **Row " + i + "** | First? | Second? | Third? |"),
  ];
  expect(parseFramework()).toBeUndefined();
  expect(parseFramework(rows.slice(0, -1).join("\n"))).toBeUndefined();
  const grid = parseFramework(rows.join("\n") + "\n\n## Examples\nExample");
  expect(grid?.planes).toEqual(["A", "B", "C"]);
  expect(grid?.matrix).toHaveLength(4);
  expect(grid?.matrix[3]).toEqual(["Row 4", "First?", "Second?", "Third?"]);
  expect(grid?.examples).toBe("Example");
});
