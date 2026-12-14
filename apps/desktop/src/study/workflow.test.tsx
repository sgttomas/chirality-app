import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { engineData, ReplayTransport, testHost } from "@chirality/engine-ui/testing";

import { AgentSession } from "../agent";
import { AgentView } from "../App";
import { Study } from "./Study";
import edition from "../../library.json";

const source = "/example/" + edition.tag + "/workflows";
const path = source + "/estimate/WORKFLOW.md";

for (const mode of ["ordinary", "study"]) {
  for (const choice of ["Project", edition.tag]) {
    it(mode + " addresses the selected " + choice + " namesake after preview", async () => {
      const data = engineData("workflow_turn");
      const own = data.workflows.find(w => w.source === "project" && w.name === "estimate")!;
      data.workflows.push({ ...own, id: path, source, path, summary: "Use the earlier estimate." });
      data.instructions[path] = "Use the office estimate.";
      const replay = new ReplayTransport(data, s => ({
        ...s, account: { state: "signedIn", email: null, plan: null },
      }));
      const connect = vi.fn(async () => ({ engine: replay.client, host: testHost }));
      const session = new AgentSession(connect);
      const u = userEvent.setup({ delay: null });
      if (mode === "study") {
        render(<Study session={session} />);
        await u.type(screen.getByRole("textbox", { name: "Account A" }), "Private draft");
        expect(connect).not.toHaveBeenCalled();
        await u.click(screen.getByRole("button", { name: "Agent" }));
      } else render(<AgentView session={session} visible />);
      expect(await screen.findByRole("button", { name: "Choose folder" })).toBeVisible();
      await act(async () => void replay.play(event => event.type === "projects"));
      await u.click(screen.getByRole("button", { name: "New thread in project" }));
      await u.click(await screen.findByRole("button", { name: /Workflow/ }));
      const menu = within(screen.getByRole("group", { name: "Workflow" }));
      await u.type(menu.getByRole("searchbox"), "estimate");
      const other = choice === "Project" ? edition.tag : "Project";
      await u.click(menu.getByRole("button", { name: "Read estimate (" + other + ")" }));
      const panel = within(screen.getByRole("complementary", { name: "Side panel" }));
      expect(await panel.findByText(other === "Project" ? own.path : path)).toBeVisible();
      const option = menu.getAllByRole("button", { name: /^estimate/ }).find(b => within(b).queryByText(choice))!;
      await u.click(option);
      const conversation = within(screen.getByRole("main"));
      await u.type(conversation.getByRole("textbox"), "Estimate this");
      if (mode === "study") {
        await u.click(screen.getByRole("button", { name: "Scratchpad" }));
        expect(screen.getByRole("textbox", { name: "Account A" })).toHaveValue("Private draft");
        await u.click(screen.getByRole("button", { name: "Agent" }));
      }
      expect(replay.sent).toEqual([]);
      expect(connect).toHaveBeenCalledTimes(1);
      await u.click(screen.getByRole("button", { name: "Send" }));
      expect(replay.sent).toMatchObject([{
        command: "start_thread",
        args: { project: "project-1", message: { text: "Estimate this", workflow: choice === "Project" ? own.id : path } },
      }]);
      expect(JSON.stringify(replay.sent)).not.toContain("Private draft");
    });
  }
}

// Recorded return with the project method removed and a supplied namesake still listed.
// The local receipt comparison repeats the deletion on disk with the real supplier.
for (const attachments of [true, false]) {
  it("retains the recorded path after deletion with attachments " + attachments, async () => {
    const data = engineData("workflow_turn");
    const old = data.workflows[0]!;
    const recorded = data.reads[0]!.view;
    const first = recorded.turns[0]!.items[0]!;
    if (first.body.kind !== "userMessage") throw Error("Expected a workflow message");
    expect(first.body.workflow).toBe(old.path);
    if (!attachments) first.body.attachments = [];
    data.workflows = [{ ...old, id: path, source, path, summary: "Library method" }];
    data.instructions[path] = "Library instructions";
    // A later message has no choice. It must not hide the earlier recorded path.
    recorded.turns.push({ id: "later", items: [{ ...first, id: "later-message",
      body: { ...first.body, text: "Another question", workflow: null, attachments: [] } }], state: { state: "completed" } });
    const replay = new ReplayTransport(data, () => ({
      ...data.after, account: { state: "signedIn", email: null, plan: null },
    }));
    replay.play();
    const read = vi.spyOn(replay.client, "readWorkflow");
    const session = new AgentSession(async () => ({
      engine: replay.client, host: testHost, thread: recorded.summary.id, panel: "workflow",
    }));
    const u = userEvent.setup({ delay: null });
    render(<Study session={session} />);
    await u.click(screen.getByRole("button", { name: "Agent" }));
    const main = within(await screen.findByRole("main"));
    const button = await main.findByRole("button", { name: "Recorded workflow · estimate/WORKFLOW.md" });
    const panel = within(screen.getByRole("complementary", { name: "Side panel" }));
    expect(button).toHaveAttribute("title", old.path);
    expect(panel.getByText(old.path)).toBeVisible();
    expect(panel.getByRole("heading", { name: "Workflow unavailable" })).toBeVisible();
    expect(panel.queryByText(path)).toBeNull();
    expect(main.getByText("Another question")).toBeVisible();
    if (attachments) {
      expect(main.getByText("scope.md")).toBeVisible();
      expect(main.getByText("sketch.png")).toBeVisible();
    }
    expect(read).not.toHaveBeenCalled();
    await u.click(main.getByRole("button", { name: /Workflow/ }));
    const picker = within(screen.getByRole("group", { name: "Workflow" }));
    await u.type(picker.getByRole("searchbox"), "estimate");
    await u.click(picker.getByRole("button", { name: "Read estimate (" + edition.tag + ")" }));
    expect(await panel.findByText("Library instructions")).toBeVisible();
    expect(panel.getByText("Current file")).toBeVisible();
    expect(panel.getByText(path)).toBeVisible();
    await u.click(button);
    expect(panel.getByText(old.path)).toBeVisible();
    expect(panel.queryByText(path)).toBeNull();
    expect(panel.queryByText("Library instructions")).toBeNull();
    expect(panel.queryByText("Current file")).toBeNull();
    expect(read.mock.calls).toEqual([[recorded.summary.project, path]]);
    expect(replay.sent).toEqual([]);
    expect(first.body.workflow).toBe(old.path);
  });
}

it("keeps each recorded ID while the catalogue loads, then reads only the requested method", async () => {
  const data = engineData("workflow_turn");
  const recorded = data.reads[0]!.view;
  const choice = data.workflows[0]!;
  const item = recorded.turns[0]!.items[0]!;
  if (item.body.kind !== "userMessage") throw Error("Missing message");
  // Simulate a second message with a retained opaque ID and no available source.
  recorded.turns.push({ id: "second", state: { state: "completed" }, items: [
    { ...item, id: "other", body: { ...item.body, attachments: [], workflow: "unlisted", text: "Later turn" } },
  ] });
  const replay = new ReplayTransport(data, () => ({
    ...data.after, account: { state: "signedIn", email: null, plan: null },
  }));
  replay.play();
  let finish!: (workflows: typeof data.workflows) => void;
  const listing = new Promise<typeof data.workflows>(resolve => { finish = resolve; });
  vi.spyOn(replay.client, "workflows").mockReturnValue(listing);
  const read = vi.spyOn(replay.client, "readWorkflow");
  const session = new AgentSession(async () => ({
    engine: replay.client, host: testHost, thread: recorded.summary.id, panel: "workflow",
  }));
  const u = userEvent.setup({ delay: null });
  render(<AgentView session={session} visible />);
  const panel = within(await screen.findByRole("complementary", { name: "Side panel" }));
  expect(await panel.findByRole("heading", { name: "Recorded workflow" })).toBeVisible();
  expect(panel.getByText("unlisted")).toBeVisible();
  await act(async () => finish(data.workflows));
  expect(panel.getByText("Workflow unavailable")).toBeVisible();
  expect(read).not.toHaveBeenCalled();
  await u.click(screen.getByRole("button", { name: "Recorded workflow · estimate" }));
  expect(await panel.findByText(choice.path)).toBeVisible();
  await u.click(screen.getByRole("button", { name: "Recorded workflow · unlisted" }));
  expect(panel.getByText("unlisted")).toBeVisible();
  expect(panel.queryByText(choice.path)).toBeNull();
  expect(read.mock.calls).toEqual([[recorded.summary.project, choice.id]]);
  expect(replay.sent).toEqual([]);
});

it("uses the listed name for the recorded path even when another method has its folder name", async () => {
  const data = engineData("workflow_turn");
  const picked = data.workflows[0]!;
  const recorded = data.reads[0]!.view;
  const body = recorded.turns[0]!.items[0]!.body;
  if (body.kind !== "userMessage") throw Error("Missing message");
  // The folder is estimate but its header now advertises alpha. Another folder advertises estimate.
  const otherPath = picked.id.replace("/estimate/", "/second-folder/");
  data.workflows = [{ ...picked, id: otherPath, path: otherPath }, { ...picked, name: "alpha" }];
  data.instructions[otherPath] = "The wrong method";
  data.instructions[picked.id] = "The selected file";
  body.threads = [{ thread: "missing-peer", title: "Pile plan" }];
  const replay = new ReplayTransport(data, () => ({
    ...data.after, account: { state: "signedIn", email: null, plan: null },
  }));
  replay.play();
  const read = vi.spyOn(replay.client, "readWorkflow");
  const session = new AgentSession(async () => ({ engine: replay.client, host: testHost, thread: recorded.summary.id }));
  render(<AgentView session={session} visible />);
  const main = within(await screen.findByRole("main"));
  const chip = main.getByRole("button", { name: "Recorded workflow · alpha" });
  expect(chip).toHaveTextContent("alpha");
  expect(chip).toHaveAttribute("title", picked.path);
  expect(main.getByRole("button", { name: "Pile plan" })).toBeDisabled();
  expect(main.getByText("sketch.png")).toBeVisible();
  expect(main.getByText("scope.md")).toBeVisible();
  await userEvent.setup({ delay: null }).click(chip);
  const panel = within(screen.getByRole("complementary", { name: "Side panel" }));
  expect(await panel.findByText("The selected file")).toBeVisible();
  expect(panel.getByRole("heading", { name: "alpha" })).toBeVisible();
  expect(panel.queryByText(otherPath)).toBeNull();
  expect(read.mock.calls).toEqual([[recorded.summary.project, picked.id]]);
  expect(replay.sent).toEqual([]);
});
