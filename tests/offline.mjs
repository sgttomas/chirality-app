import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import JSZip from "jszip";
import { parse } from "yaml";
import { report } from "./advisory.mjs";
import { exerciseCaseOpening } from "./open-case.mjs";

const source = JSON.parse(readFileSync("frontend/desk/catalog.json"));
const file = resolve("dist/Chirality.html");
const html = readFileSync(file, "utf8");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--disable-background-networking", "--disable-component-update", "--disable-sync"],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 920 } });
  page.setDefaultTimeout(6000);
  const errors = [];
  const external = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (req) => {
    if (/^https?:/.test(req.url())) external.push(req.url());
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.sample = text;
        },
      },
    });
  });
  const coverage = [];
  async function reload() {
    coverage.push(...(await page.coverage.stopJSCoverage()));
    await page.coverage.startJSCoverage();
    await page.reload();
  }
  await page.coverage.startJSCoverage();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const clipboard = () => page.evaluate(() => window.sample);
  async function download(name) {
    const [download] = await Promise.all([page.waitForEvent("download"), button(name).click()]);
    return readFileSync(await download.path());
  }
  async function open(name, filename, buffer) {
    await field(name).setInputFiles({ name: filename, mimeType: "text/plain", buffer });
  }
  const url = pathToFileURL(file).href;
  await page.goto(url);
  const licences = await page.evaluate(
    () => document.querySelector("#licences").content.textContent,
  );
  for (const line of [
    "Vitaly Puzrin",
    "Jean-loup Gailly and Mark Adler",
    "3. This notice may not be removed",
    "Calvin Metcalf, Jordan Harband",
    "Barnesandnoble.com",
    "Brian Cavalier",
    "Copyright Node.js contributors",
    "Julian Gruber",
    "Isaac Z. Schlueter",
    "Feross Aboukhadijeh",
    "Nathan Rajlich",
  ])
    assert(licences.includes(line), "Missing browser notice: " + line);
  for (const name of ["jszip", "lie", "immediate", "pako", "readable-stream", "setimmediate"]) {
    const pkg = JSON.parse(readFileSync("node_modules/" + name + "/package.json"));
    assert(licences.includes(name + " " + pkg.version), "Missing browser package " + name);
  }
  const door = (i) => page.locator(".door").nth(i).click();
  const way = (i) => page.locator(".ways button").nth(i).click();
  assert.equal(source.draft, undefined);
  const workshop = source.methods.find((m) => m.name === "engineer-the-environment");
  const thinking = source.methods.find((m) => m.name === "develop-my-thinking");
  const author = source.methods.find((m) => m.name === "develop-a-method");
  const matrix = source.methods.find((m) => m.name === "create-skill").files[
    "resources/framework-matrix.md"
  ];
  assert(workshop && thinking && author && matrix);
  const all = source.methods.length;
  assert.equal(all, 32);
  const results = page.locator(".method-row .result");
  await page.getByRole("heading", { name: "What would you like to do?" }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  const icon = readFileSync("frontend/artwork/chirality.svg").toString("base64");
  const mark = page.locator(".signature img");
  assert.equal(await mark.getAttribute("src"), "data:image/svg+xml;base64," + icon);
  assert.equal(
    await mark.evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth;
    }),
    128,
  );
  assert.deepEqual(await page.locator(".door-title").allInnerTexts(), [
    "Develop my thinking",
    "Develop a method",
    "Engineer the environment",
  ]);
  for (const family of ["Sans", "Serif", "Mono"]) {
    assert(html.includes("IBMPlex" + family) && html.includes("SIL OPEN FONT LICENSE"));
    assert(
      await page.evaluate(
        async (f) => (await document.fonts.load('400 15px "Chirality Plex ' + f + '"')).length > 0,
        family,
      ),
    );
  }
  assert.equal(await page.locator(".ways button").count(), matrix ? 4 : 3);
  assert.equal(await page.getByText("Recognize a situation?").count(), 0);
  assert.equal(await page.getByText("Worked example").count(), 0);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator('.ch-desk[data-tone="dark"]').waitFor();
  await page.emulateMedia({ colorScheme: "light" });
  await page.locator('.ch-desk[data-tone="light"]').waitFor();
  const search = field("Find a skill");
  await way(1);
  await button("Make it in a spreadsheet").click();
  const step = results.filter({ hasText: "Which inputs and assumptions" });
  const prompt = await step.locator("small").innerText();
  assert.equal(await step.locator("strong").innerText(), "Analysis binding");
  await search.fill(prompt);
  assert.deepEqual(await results.locator("strong").allInnerTexts(), ["Analysis binding"]);
  await search.press("Enter");
  assert.equal(await page.locator(".name-line h1").innerText(), "Analysis binding");
  await way(0);
  for (const [query, expected] of [
    ["excel", "Develop an instrument"],
    ["estimate", "Question the comparison"],
    ["handover", "Develop an instrument"],
    ["automation", "Create workflow"],
    ["stale", "Exercise the system"],
    ["Excel handover", "Develop an instrument"],
  ]) {
    await search.fill(query);
    const matches = await results.locator("strong").allInnerTexts();
    assert(matches.includes(expected), `Missing ${expected} for ${query}: ${matches}`);
  }
  await search.press("Enter");
  assert.equal(await page.locator(".name-line h1").innerText(), "Develop an instrument");
  await button("Show source").click();
  assert.equal(
    await page.locator(".ch-reader>pre").textContent(),
    source.methods.find((m) => m.name === "develop-an-instrument").files["SKILL.md"],
  );
  await way(0);
  for (const action of ["click", "keyboard", "escape"]) {
    await search.fill("scope");
    await results.first().waitFor();
    if (action === "click") await button("Clear search").click();
    if (action === "keyboard") await button("Clear search").press("Enter");
    if (action === "escape") await results.first().press("Escape");
    assert.equal(await search.inputValue(), "", "Clear via " + action);
    assert.equal(await page.locator("h1").innerText(), "What would you like to do?");
    assert(await search.evaluate((el) => document.activeElement === el));
  }
  await search.fill("project-setup");
  await search.press("Enter");
  await button("Clear search").click();
  assert.equal(await search.inputValue(), "");
  assert.equal(await page.locator(".name-line h1").innerText(), "Project setup");
  await search.fill("project-setup");
  await search.press("Enter");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("h1").innerText(), "Search");
  await page.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "");
  assert.equal(await page.locator("h1").innerText(), "What would you like to do?");
  const originLabel = page.locator(".back-line .mono");
  async function checkSource(source) {
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 790 });
      assert(await originLabel.isVisible(), "Missing origin at " + width);
      assert((await originLabel.innerText()).includes(source), "Wrong origin at " + width);
      assert(await originLabel.evaluate((el) => el.getBoundingClientRect().right <= innerWidth));
    }
    await page.setViewportSize({ width: 1440, height: 920 });
  }
  await door(0);
  assert.equal(await page.getByText("Worked example").count(), 0);
  assert.equal(await page.locator(".name-line h1").innerText(), "Develop my thinking");
  assert.equal(await button("Compare").count(), 0);
  await button("Show source").click();
  assert.equal(await page.locator(".ch-reader>pre").textContent(), thinking.files["SKILL.md"]);
  await way(0);
  await door(1);
  assert.equal(await page.getByText("Worked example").count(), 0);
  const intent = "Try a new interview method.  Keep / private.";
  assert.equal(await page.locator(".name-line h1").innerText(), "Develop a method");
  assert.equal(await button("Compare").count(), 0);
  await button("Brief").click();
  await field("Your steering").fill(intent);
  assert.equal(
    await page.locator(".ch-preview pre").textContent(),
    intent + "\n\nUse the following instructions for this request.\n\n" + author.files["SKILL.md"],
  );
  await way(1);
  await button("Make it in a spreadsheet").click();
  assert.equal(await page.getByText("Worked example").count(), 0);
  await way(0);
  await door(1);
  await button("Brief").click();
  assert.equal(await field("Your steering").inputValue(), intent);
  await way(1);
  for (let i = 0; i < 4; i++) {
    await page.locator(".path-list button").nth(i).click();
    assert((await results.count()) >= 2);
    assert.equal(await page.getByText("Worked example").count(), 0);
  }
  await page.locator(".ways button").last().click();
  assert.equal(await results.count(), all);
  await button("A–Z").click();
  assert.equal(await results.count(), all);
  await button("Pin Project setup").click();
  await button("Pinned skills").click();
  assert.equal(await results.count(), 1);
  await results.first().click();
  await button("Show source").click();
  assert.equal(
    await page.locator(".ch-reader>pre").textContent(),
    source.methods.find((m) => m.name === "project-setup").files["SKILL.md"],
  );
  await button("Formatted text").click();
  if (matrix) {
    await button("Framework").click();
    const expected = matrix
      .split("\n")
      .filter((line) => line.startsWith("| **"))
      .slice(0, 4)
      .flatMap((line) =>
        line
          .split("|")
          .slice(2, 5)
          .map((cell) => cell.trim()),
      );
    const cells = page.locator(".matrix-line button");
    assert.equal(expected.length, 12);
    assert.deepEqual(await cells.allInnerTexts(), expected);
    await cells.last().click();
    await button("Choose a skill").click();
    await button("Prepare brief for Develop a method").click();
    assert.equal(await field("Your steering").inputValue(), intent);
    await button("Add to brief").click();
    assert.equal(await field("Your steering").inputValue(), intent + "\n\n" + expected[11]);
  }
  await way(0);
  await door(2);
  await checkSource(workshop.source);
  assert.equal(await button("To draft").count(), 0);
  assert.equal(await button("Compare").getAttribute("aria-pressed"), "true");
  assert.equal(await button("Other starting points").count(), 0);
  assert.equal(await field("The same request").inputValue(), "");
  assert.equal(await field("One instruction to vary").inputValue(), "");
  assert(await button("Observe").isDisabled());

  // Two messages, one case. The answer key never belongs on the clipboard.
  const request = "Allow 32 additional checking hours in Friday’s forecast.";
  const cue = "Find the project procedure first.";
  await field("The same request").fill(request);
  await field("One instruction to vary").fill(cue);
  await button("What to look for").click();
  await field("What would change your decision?").fill("Private criterion");
  await button("Copy A").click();
  assert.equal(await clipboard(), request);
  await button("Copy B").click();
  assert.equal(await clipboard(), request + "\n\n" + cue);
  await field("Instruction in B").selectOption("file");
  assert.equal((await download("Save file")).toString(), cue);
  await field("Instruction in B").selectOption("later");
  await button("Copy separately").click();
  assert.equal(await clipboard(), cue);
  await button("Swap A and B").click();
  await button("Observe").click();
  await field("What happened in A?").fill("A finding kept in this case.");
  const saved = await download("Save case");
  assert.equal(JSON.parse(saved).trial.question, "Private criterion");
  await button("Prepare").click();
  assert.equal(await field("The same request").isEditable(), false);
  await button("Try a variation").click();
  await field("The same request").fill("A new request.");
  await open("Open saved comparison", "bad.json", Buffer.from("{}"));
  await page.getByRole("alert").waitFor();
  assert.equal(await field("The same request").inputValue(), "A new request.");
  await button("Start blank").click();
  assert.equal(await page.locator(".ch-note[role='alert']").count(), 0);
  assert.equal(
    await page.getByRole("alert").locator("p").innerText(),
    "Replace this case with a blank case?",
  );
  await button("Replace case").click();
  assert.equal(await field("The same request").inputValue(), "");
  await button("Previous case").click();
  assert.equal(await field("The same request").inputValue(), "A new request.");
  await open("Open saved comparison", "case.json", saved);
  assert.equal(
    await page.getByRole("alert").locator("p").innerText(),
    "Replace this case with an unnamed case?",
  );
  await button("Replace case").click();
  assert.equal(await field("The same request").inputValue(), request);
  await reload();
  await exerciseCaseOpening(page, saved);
  // Leaving either file picker cancels a slow read, even when Compare is the destination.
  for (const fromDiscover of [false, true]) {
    await reload();
    if (!fromDiscover) await door(2);
    await page.evaluate(() => {
      const orig = File.prototype.arrayBuffer;
      window.__origArrayBuffer = orig;
      window.__releaseRead = null;
      File.prototype.arrayBuffer = function () {
        const read = orig.call(this);
        return new Promise((resolve, reject) => {
          window.__releaseRead = () => read.then(resolve, reject);
        });
      };
    });
    await open("Open saved comparison", "case.json", saved);
    await page.waitForFunction(() => typeof window.__releaseRead === "function");
    if (fromDiscover) await door(2);
    else {
      await button("Brief").click();
      await button("Compare").click();
    }
    await field("The same request").fill("Typed while reading.");
    await page.evaluate(async () => {
      File.prototype.arrayBuffer = window.__origArrayBuffer;
      await window.__releaseRead();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    assert.equal(await field("The same request").inputValue(), "Typed while reading.");
    assert.equal(await button("Replace case").count(), 0);
  }
  await reload();
  await door(2);
  await open("Open saved comparison", "case.json", saved);
  await page.waitForFunction(
    (want) => document.querySelector('[data-desk-field="request"]')?.value === want,
    request,
  );
  assert.equal(await field("The same request").inputValue(), request);
  await button("Observe").click();
  assert.equal(await field("What happened in A?").inputValue(), "A finding kept in this case.");
  await button("Prepare").click();

  // The full brief contains only the selected instructions plus the person's steering.
  await button("Brief").click();
  await field("Your steering").fill("Try this first.");
  await button("Copy brief").click();
  const message = await clipboard();
  assert.equal(message, await page.locator(".ch-preview pre").textContent());
  assert(message.endsWith(workshop.files["SKILL.md"]));
  assert(!message.includes("Private criterion"));
  assert.equal((await download("Save brief")).toString(), message);
  await button("Edit a copy").click();
  await field("Editable skill copy").fill("A different approach.");
  await button("Show original").click();
  const originalText = workshop.files["SKILL.md"];
  const expectedOriginal = originalText.slice(originalText.indexOf("\n---\n", 4) + 5);
  assert.equal(
    await page.getByLabel("Original skill").locator("pre").textContent(),
    expectedOriginal,
  );
  await button("Brief").click();
  await field("Skill to include").selectOption("variation");
  await button("Copy brief").click();
  const editedBrief = await clipboard();
  assert(editedBrief.includes('name: "engineer-the-environment-local"'));
  assert(editedBrief.endsWith("A different approach."));
  await button("Edit a copy").click();
  await button("Discard copy").click();
  await button("Discard changes").click();
  await button("Brief").click();
  assert(await button("Copy brief").isDisabled());
  await button("Restore copy").click();
  assert((await page.locator(".ch-preview pre").textContent()).endsWith("A different approach."));

  await search.fill("bounded-reconciliation");
  await search.press("Enter");
  await button("the scope leads").click();
  assert.equal(await page.locator(".ch-article h3 mark").textContent(), "What a scope says");
  await page.locator(".back-line button").click();
  assert.equal(await page.locator(".name-line h1").innerText(), "Bounded reconciliation");

  // Read and export the release package before making a separate variation.
  await field("Find a skill").fill("create-skill");
  assert.equal(
    await page
      .locator(".method-row strong")
      .filter({ hasText: /create skill/i })
      .count(),
    1,
  );
  await field("Find a skill").fill("create-workflow");
  assert.equal(
    await page
      .locator(".method-row strong")
      .filter({ hasText: /create workflow/i })
      .count(),
    1,
  );
  await field("Find a skill").fill("Excel");
  assert.equal(
    await page
      .locator(".method-row strong")
      .filter({ hasText: /develop an instrument/i })
      .count(),
    1,
  );
  await field("Find a skill").fill("conduct-independent-review");
  assert.equal(
    await page
      .locator(".method-row strong")
      .filter({ hasText: /conduct independent review/i })
      .count(),
    1,
  );
  await field("Find a skill").fill("project-setup");
  await page
    .locator(".method-row strong")
    .filter({ hasText: /project setup/i })
    .first()
    .click();
  const original = source.methods.find((m) => m.name === "project-setup");
  await page.locator(".ch-basis summary").click();
  const conditions = await page.locator(".ch-basis").innerText();
  for (const detail of [
    original.origin.identity,
    original.origin.release,
    original.origin.path,
    original.origin.packageSha256,
  ])
    assert(conditions.includes(detail));
  async function checkPackage(name, entry) {
    const archive = await JSZip.loadAsync(await download("Save package"));
    const folder = "skills/" + name + "/";
    assert.deepEqual(
      Object.keys(archive.files)
        .filter((f) => !archive.files[f].dir)
        .sort(),
      ["LICENSE.md", "SOURCE.json", ...Object.keys(original.files).map((f) => folder + f)].sort(),
    );
    assert.equal(await archive.file("LICENSE.md").async("string"), source.notice);
    assert.deepEqual(JSON.parse(await archive.file("SOURCE.json").async("string")), {
      source: original.origin,
      entry: folder + "SKILL.md",
      edited: name !== original.name,
    });
    for (const [path, content] of Object.entries(original.files)) {
      const member = archive.file(folder + path);
      assert.equal(
        member.unixPermissions,
        original.executable.includes(path) ? 0o100755 : 0o100644,
      );
      assert.equal(await member.async("string"), path === "SKILL.md" ? entry : content);
    }
  }
  await checkPackage(original.name, original.files["SKILL.md"]);
  await button("structural preparation").click();
  assert.equal(await field("Read a resource").inputValue(), "resources/current-project.md");
  assert.equal(await page.locator(".ch-reader mark").textContent(), "## Structural preparation");
  assert.equal(
    await page.locator(".ch-reader > pre").textContent(),
    original.files["resources/current-project.md"],
  );
  await button("Back to skill").click();
  await field("Read a resource").selectOption("execution.json");
  await checkSource(original.source);
  assert.equal(
    await page.locator(".ch-reader > pre").textContent(),
    original.files["execution.json"],
  );
  await button("Back to skill").click();
  await button("Edit a copy").click();
  await checkSource(original.source);
  await field("Local skill name").fill("software-prd");
  assert.equal(await button("Save package").count(), 0);
  await field("Local skill name").fill("my-setup");
  await field("Editable skill copy").fill("# New setup\n\nInspect the working copy first.");
  const markdown = await download("Save file");
  await checkPackage("my-setup", markdown.toString());
  const fields = parse(markdown.toString().split("---\n")[1]);
  assert.equal(fields.name, "my-setup");
  assert.equal(fields.metadata["chirality-status"], "local-draft");
  assert.equal(fields.metadata["chirality-release"], original.origin.release);
  assert.equal(fields.metadata["chirality-origin"], original.origin.identity);
  assert.equal(fields.metadata["chirality-commit"], original.origin.commit);
  assert.equal(fields.metadata["chirality-path"], original.origin.path);
  await reload();
  await open("Open a skill file", "my-setup.md", markdown);
  await page.getByText("Single local file").waitFor();
  assert.equal(await button("Save package").count(), 0);
  await button("Copy skill").click();
  assert.equal(await clipboard(), markdown.toString());

  // A file name and metadata supplied by another client cannot claim the bundled entry.
  for (const origin of ["user", "project"]) {
    const local = `---\nname: project-setup\n---\n${origin} <img src="https://invalid.invalid/x">`;
    await open("Open a skill file", origin + ".md", Buffer.from(local));
    await page.getByRole("heading", { name: /project setup/i }).waitFor();
    await page
      .locator(".ch-reader > pre")
      .filter({ hasText: origin + " <img" })
      .waitFor();
    await button("Copy skill").click();
    assert.equal(await clipboard(), local);
    await checkSource("Local file · " + origin + ".md");
    await button("Edit a copy").click();
    await checkSource("Local file · " + origin + ".md");
  }
  await field("Find a skill").fill("project-setup");
  assert.equal(
    await page
      .locator(".method-row strong")
      .filter({ hasText: /project setup/i })
      .count(),
    3,
  );
  assert.deepEqual(external, []);

  await page.keyboard.press("Escape");
  for (const width of [1120, 850, 670, 390, 320]) {
    await page.setViewportSize({ width, height: 790 });
    await page.locator(".utilities .icon-button").last().click();
    for (let i = 0; i < (matrix ? 4 : 3); i++) {
      await way(i);
      const over = await page.evaluate(() =>
        [...document.querySelectorAll(".ch-content,.surface,.ways,.mast,.method-row,.doorways")]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className),
      );
      assert.deepEqual(over, [], "Overflow on " + i + " at " + width);
    }
    await way(0);
    await door(1);
    if (width <= 850) {
      await page.keyboard.press("/");
      assert(await field("Find a skill").evaluate((el) => document.activeElement === el));
      await page.keyboard.press("Escape");
    }
    assert(
      await page.evaluate(() => {
        const pane = document.querySelector(".ch-content");
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          pane.scrollWidth <= pane.clientWidth + 1
        );
      }),
      "Horizontal overflow at " + width,
    );
  }
  await reload();
  await button("Pinned skills").click();
  assert.equal(await results.count(), 0);
  await way(0);
  await door(1);
  await button("Brief").click();
  assert.equal(await field("Your steering").inputValue(), "");
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "Offline case, variations, private notes, exact brief, package, namesakes, keyboard and narrow view passed.",
  );
  coverage.push(...(await page.coverage.stopJSCoverage()));
  try {
    report(coverage, html, process.env.VERIFIED_BASE);
  } catch (error) {
    console.warn("Advisory coverage unavailable:", error.message);
  }
} finally {
  await browser.close();
}
