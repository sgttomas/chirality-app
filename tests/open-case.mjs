import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/** @param {import("playwright-core").Page} page
 *  @param {Buffer} saved A real comparison download with observations. */
export async function exerciseCaseOpening(page, saved) {
  const input = page.getByLabel("Open saved comparison", { exact: true });
  const request = page.getByLabel("The same request", { exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const discover = () => page.locator(".ways button").first().click();
  const compare = () => page.locator(".door").last().click();
  const pane = page.locator(".ch-content");
  const question = page.getByRole("alert").locator("p");
  const unnamed = "Replace this case with an unnamed case?";
  const open = (buffer) =>
    input.setInputFiles({ name: "review.json", mimeType: "application/json", buffer });
  const check = async (expected) => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button("Save case").click(),
    ]);
    assert.deepEqual(await readFile(await download.path()), expected);
  };

  // Playwright catches file windows only while something listens. Listening from here on keeps the
  // key press below from reaching the browser first, which then cancels a window nobody sees.
  page.on("filechooser", () => {});
  // A local namesake has no comparison page and cannot be a file target.
  await page.getByLabel("Open a skill file").setInputFiles({
    name: "mine.md",
    mimeType: "text/plain",
    buffer: Buffer.from("---\nname: engineer-the-environment\n---\n# Local method"),
  });
  await page.getByText("Single local file").waitFor();
  assert.equal(await button("Compare").count(), 0);
  await discover();
  assert.equal(await input.count(), 1);
  await input.focus();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.keyboard.press("Enter"),
  ]);
  await chooser.setFiles({ name: "review.json", mimeType: "application/json", buffer: saved });
  await button("Save case").waitFor();
  assert.equal(await button("Compare").getAttribute("aria-pressed"), "true");
  await check(saved);

  await page.setViewportSize({ width: 390, height: 560 });
  await request.evaluate((el) => el.setSelectionRange(3, 7));
  await pane.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  assert((await pane.evaluate((el) => el.scrollTop)) > 0);
  await discover();
  await open(Buffer.from("{}"));
  await page.getByRole("alert").waitFor();
  await page.locator(".door").last().waitFor();
  const other = JSON.parse(saved);
  other.trial.name = "Second case";
  const replacement = Buffer.from(JSON.stringify(other, null, 2) + "\n");
  await open(replacement);
  await button("Replace case").waitFor();
  assert.equal(await question.innerText(), "Replace this case with Second case?");
  assert(await button("Cancel").evaluate((el) => document.activeElement === el));
  await page.keyboard.press("Escape");
  await compare();
  assert((await pane.evaluate((el) => el.scrollTop)) > 0);
  assert.equal(await request.evaluate((el) => el.selectionStart), 3);
  await check(saved);
  await pane.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await discover();
  await open(replacement);
  await button("Replace case").click();
  await button("Save case").waitFor();
  assert.equal(await pane.evaluate((el) => el.scrollTop), 0);
  assert.notEqual(await request.evaluate((el) => el.selectionStart), 3);
  await check(replacement);
  await discover();
  const spaces = JSON.parse(saved);
  spaces.trial.name = "   ";
  for (const contents of [saved, Buffer.from(JSON.stringify(spaces))]) {
    await open(contents);
    assert.equal(await question.innerText(), unnamed);
    await button("Cancel").click();
  }
  await compare();
  await check(replacement);
  await button("Previous case").click();
  assert.equal(await question.innerText(), unnamed);
  await button("Replace case").click();
  await check(saved);
  await page.setViewportSize({ width: 1440, height: 920 });
}
