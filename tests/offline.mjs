import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import JSZip from "jszip";
import { parse } from "yaml";
import { report } from "./advisory.mjs";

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
  await page.getByRole("heading", { name: "Engineer the environment" }).waitFor();
  assert.equal(await button("To draft").count(), 0);

  // Two messages, one case. The answer key never belongs on the clipboard.
  await button("Other starting points").click();
  const item = page.locator(".ch-points details").first();
  await item.locator("summary").click();
  assert.equal(await page.locator(".ch-points details").count(), 7);
  await item.getByRole("button", { name: "Copy instruction" }).click();
  assert.equal(await clipboard(), await item.locator("p").textContent());
  await button("Engineer the environment").click();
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
  await button("Compare").click();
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
  await reload();
  await open("Open saved comparison", "case.json", saved);
  await button("Replace case").click();
  assert.equal(await field("The same request").inputValue(), request);
  await button("Compare").click();
  assert.equal(await field("What happened in A?").inputValue(), "A finding kept in this case.");
  await button("Prepare").click();

  // The full brief contains only the selected instructions plus the person's steering.
  await button("Prepare a brief").click();
  await field("Your steering").fill("Try this first.");
  await button("Copy brief").click();
  const message = await clipboard();
  assert.equal(message, await page.locator(".ch-preview pre").textContent());
  assert(message.endsWith(source.draft.files["SKILL.md"]));
  assert(!message.includes("Private criterion"));
  assert.equal((await download("Save brief")).toString(), message);
  await button("Edit a copy").click();
  await field("Editable skill copy").fill("A different approach.");
  await button("Show original").click();
  assert(
    (await page.getByLabel("Original skill").textContent()).includes(
      "name: engineer-the-environment",
    ),
  );
  await button("Brief").click();
  await field("Skill to include").selectOption("variation");
  await button("Copy brief").click();
  assert((await clipboard()).endsWith("A different approach."));
  await button("Edit a copy").click();
  await button("Discard copy").click();
  await button("Discard changes").click();
  await button("Brief").click();
  assert(await button("Copy brief").isDisabled());
  await button("Restore copy").click();
  assert((await page.locator(".ch-preview pre").textContent()).endsWith("A different approach."));

  // Read and export the release package before making a separate variation.
  await field("Find a skill").fill("create-skill");
  assert.equal(
    await page
      .locator(".ch-navrows button")
      .filter({ hasText: /create skill/i })
      .count(),
    1,
  );
  await field("Find a skill").fill("create-workflow");
  assert.equal(
    await page
      .locator(".ch-navrows button")
      .filter({ hasText: /create workflow/i })
      .count(),
    0,
  );
  await field("Find a skill").fill("project-setup");
  await page
    .locator(".ch-navrows button")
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
  assert.equal(
    await page.locator(".ch-reader > pre").textContent(),
    original.files["execution.json"],
  );
  await button("Back to skill").click();
  await button("Edit a copy").click();
  await field("Local skill name").fill("software-prd");
  assert.equal(await button("Save package").count(), 0);
  await field("Local skill name").fill("my-setup");
  await field("Editable skill copy").fill("# New setup\n\nInspect the working copy first.");
  const markdown = await download("Save file");
  await checkPackage("my-setup", markdown.toString());
  const fields = parse(markdown.toString().split("---\n")[1]);
  assert.equal(fields.name, "my-setup");
  assert.equal(fields.metadata["chirality-status"], "local-draft");
  assert.equal(fields.metadata["chirality-release"], "library-v5.0.0");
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
  }
  assert.equal(
    await page
      .locator(".ch-navrows button")
      .filter({ hasText: /project setup/i })
      .count(),
    3,
  );
  assert.deepEqual(external, []);

  for (const width of [1120, 850, 390, 320]) {
    await page.setViewportSize({ width, height: 790 });
    await page.emulateMedia({ colorScheme: width % 3 === 0 ? "dark" : "light" });
    if (width <= 850) {
      await button("Browse skills").click();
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
