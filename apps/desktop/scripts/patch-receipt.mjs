// Only in the disposable receiver trial. The supplier itself requests and applies each file edit.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect } from "vitest";

const cases = ["declined", "allowed", "stopped"];
const settings = { values: { model: "gpt-6.2-sol", effort: "low" }, access: "readOnly" };
const timeout = { timeout: 20_000 };
const contents = name => "local " + name;
const file = name => name + ".txt";
const read = path => existsSync(path) ? readFileSync(path, "utf8") : null;
const main = () => within(screen.getByRole("main"));
const side = () => within(screen.getByRole("complementary", { name: "Side panel" }));

export function patchRequest(body, lines, results) {
  const name = cases.find(example => lines.includes("Local file " + example));
  if (!name) return null;
  const key = "local_" + name;
  const output = body.input.find(item => item.type === "custom_tool_call_output" && item.call_id === key);
  if (output) {
    results.push({ name, output: JSON.stringify(output.output) });
    // Leave a real turn in progress after its completed change, until the person presses Stop.
    return name === "stopped" ? "hold" : null;
  }
  return {
    type: "custom_tool_call", name: "apply_patch", id: "ctc_" + key, call_id: key, status: "completed",
    input: ["*** Begin Patch", "*** Add File: " + file(name), "+" + contents(name), "*** End Patch", ""].join("\n"),
  };
}

async function returned(client, entry, mount) {
  const { id, name, path, expected } = entry;
  const view = await client.engine.readThread(id);
  expect(view.summary.project).toBe(client.project.id);
  expect(view.turns.at(-1).state.state).toBe(name === "stopped" ? "interrupted" : "completed");
  const items = view.turns.flatMap(turn => turn.items).filter(item => item.body.kind === "fileChange");
  // The selected Engine reports a completed diff even when the supplier says the patch was rejected.
  expect(items).toMatchObject([{ done: true, body: { files: [{ path, diff: contents(name) + "\n" }] } }]);
  expect(read(path)).toBe(expected);
  const ui = await mount(client, false, id);
  try {
    expect(main().getByText("Recorded patch · outcome unverified")).toBeVisible();
    fireEvent.click(side().getByRole("tab", { name: /^Changes/ }));
    expect(side().getByText("Recorded patches · outcome unverified")).toBeVisible();
    expect(side().getByRole("table")).toHaveTextContent(contents(name));
    fireEvent.click(side().getByRole("button", { name: "Preview" }));
    if (name === "declined") {
      expect(await side().findByText(/not found|no such file/i, {}, timeout)).toBeVisible();
      expect(side().queryByText(contents(name))).toBeNull();
    } else {
      const preview = await side().findByText(contents(name), { selector: "pre" }, timeout);
      expect(preview.textContent).toBe(expected);
    }
    expect(read(path)).toBe(expected);
  } finally {
    ui.unmount();
  }
}

export async function comparePatches(client, results, mount) {
  const history = [];
  for (const name of cases) {
    const path = join(client.project.path, file(name));
    expect(read(path)).toBeNull();
    const prompt = { text: "Local file " + name, attachments: [], workflow: null, threads: [] };
    const id = await client.engine.startThread(client.project.id, "codex", prompt, settings);
    await expect.poll(async () => (await client.engine.snapshot()).pending.map(p => p.thread), timeout).toEqual([id]);
    const [pending] = (await client.engine.snapshot()).pending;
    expect(pending.request).toMatchObject({ kind: "fileChange", files: [{ path, diff: contents(name) + "\n" }] });
    expect(read(path)).toBeNull();
    const ui = await mount(client, false, id);
    const expected = name === "declined" ? null : contents(name) + "\n";
    try {
      const approval = within(screen.getByRole("dialog", { name: "Make these changes?" }));
      expect(approval.getByText(file(name))).toBeVisible();
      const choice = name === "declined" ? "Decline" : "Allow";
      await act(async () => {
        fireEvent.click(approval.getByRole("button", { name: choice }));
        await client.action();
      });
      expect(client.actions.at(-1)).toEqual({
        command: "answer", args: { request: pending.id, answer: { kind: choice.toLowerCase() } },
      });
      await expect.poll(() => results.some(row => row.name === name), timeout).toBe(true);
      const result = results.find(row => row.name === name);
      if (name === "declined") expect(result.output).toMatch(/rejected by user/i);
      else expect(result.output).toContain(file(name));
      expect(read(path)).toBe(expected);
      if (name === "stopped") {
        await act(async () => {
          fireEvent.click(main().getByRole("button", { name: "Stop" }));
          await client.action();
        });
        expect(client.actions.at(-1)).toEqual({ command: "interrupt", args: { thread: id } });
      }
    } finally {
      ui.unmount();
    }
    await expect.poll(async () => (await client.engine.snapshot()).threads.find(t => t.id === id)?.status.state,
      timeout).toBe("idle");
    const entry = { id, name, path, expected };
    await returned(client, entry, mount);
    history.push(entry);
  }
  expect(client.actions.map(a => a.command)).toEqual(["answer", "answer", "answer", "interrupt"]);
  expect(results.map(row => row.name)).toEqual(cases);
  return history;
}

export async function compareReopened(client, history, mount) {
  for (const entry of history) await returned(client, entry, mount);
  expect(client.actions).toHaveLength(0);
  return history.map(({ name, expected }) => ({ name, filePresent: expected !== null, recordedDiff: true }));
}
