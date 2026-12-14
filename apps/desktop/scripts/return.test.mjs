// Composite replays. A local stand-in writes disposable files when the addressed request is allowed.
// No recorded command is executed. The pinned data has no combined edit, Stop and history-gap recording.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { codexAccount, engineData, ReplayTransport, testHost } from "@chirality/engine-ui/testing";
import { AgentSession } from "../src/agent";
import { Study } from "../src/study/Study";

const lead = "00000000-0000-0000-0000-000000000002";
const worker = "00000000-0000-0000-0000-000000000005";
const project = "project-1";
const target = "second.txt";
const peer = "other.txt";
const button = name => screen.getByRole("button", { name });
const click = async element => { await act(async () => { fireEvent.click(element); }); };
const side = () => within(screen.getByRole("complementary", { name: "Side panel" }));
const main = () => within(screen.getByRole("main"));
const nav = () => within(screen.getByRole("navigation", { name: "Projects" }));
const files = directory => Object.fromEntries(readdirSync(directory).sort().map(file =>
  [file, readFileSync(join(directory, file), "utf8")]));
const request = name => engineData(name).events.find(event => event.type === "pending").request;
const change = engineData("file_change").events.find(event => event.type === "item" && event.item.done && event.item.body.kind === "fileChange");
const interrupted = engineData("interrupt").events.find(event => event.type === "turnEnded");

function patchEvent(directory, done) {
  const event = structuredClone(change);
  event.thread = worker;
  event.turn = "write-turn";
  event.item.done = done;
  event.item.body.files[0].path = join(directory, target);
  return event;
}

function scene(kind, directory) {
  const data = engineData(kind);
  data.after.projects[0].path = directory;
  const writing = request("file_change");
  writing.id = "edit:1";
  writing.thread = worker;
  writing.request.files[0].path = join(directory, target);
  const question = request("question");
  question.id = "question:1";
  question.thread = lead;
  data.after.pending = [writing, question];
  for (const read of data.reads) {
    const thread = data.after.threads.find(t => t.id === read.view.summary.id);
    thread.status.state = thread.id === worker ? "needsApproval" : "needsAnswer";
    read.view.summary = structuredClone(thread);
    read.view.seq = data.after.seq;
    const items = thread.id === worker ? [patchEvent(directory, false).item] : [];
    read.view.turns.push({ id: thread.id === worker ? "write-turn" : "lead-turn", state: { state: "running" }, items });
  }
  return data;
}

async function open(data, directory, thread) {
  const replay = new ReplayTransport(data, () => codexAccount(structuredClone(data.after), { state: "signedIn", email: null, plan: null }));
  replay.play();
  const current = join(directory, target);
  const respond = replay.client.answer;
  // Apply only an explicitly permitted file request from this scene, using its ID at receipt.
  vi.spyOn(replay.client, "answer").mockImplementation(async (id, answer) => {
    const pending = data.after.pending.find(request => request.id === id);
    if (!pending) throw Error("Unknown request " + id);
    await respond(id, answer);
    if (answer.kind === "allow" && pending.request.kind === "fileChange") {
      const [proposal] = pending.request.files;
      if (proposal.path !== current) throw Error("Unexpected file");
      writeFileSync(current, proposal.diff, { flag: "wx" });
    }
  });
  const preview = vi.spyOn(replay.client, "readFile").mockImplementation(async (folder, path) => {
    expect([folder, path]).toEqual([project, current]);
    if (!existsSync(current)) throw { kind: "notFound", what: path };
    return readFileSync(current, "utf8");
  });
  const interrupt = vi.spyOn(replay.client, "interrupt");
  const session = new AgentSession(async () => ({ engine: replay.client, host: testHost, thread, panel: "changes" }));
  const ui = render(createElement(Study, { session }));
  await click(button("Agent"));
  await screen.findByRole("navigation", { name: "Projects" });
  expect(session.current()).toEqual({ project, thread });
  const state = session.state();
  expect(state.phase).toBe("ready");
  const snapshot = () => state.store.get().model.snapshot;
  const pending = () => snapshot().pending.map(p => [p.thread, p.id]);
  const active = thread => state.store.get().model.views[thread].turns.at(-1);
  async function play(...events) {
    data.events.push(...events);
    await act(async () => { replay.play(); });
  }
  return { ...ui, replay, session, pending, active, play, interrupt, preview };
}

// Construct the next independent public read from the scripted outcomes, never from the UI store.
function restored(data, stopped, gap = false) {
  const next = structuredClone(data);
  next.after.seq = next.before.seq + next.events.length;
  next.after.pending = next.after.pending.filter(request => stopped && request.thread === lead);
  for (const { view } of next.reads) {
    view.seq = next.after.seq;
    view.summary = next.after.threads.find(t => t.id === view.summary.id);
    view.summary.status.state = !stopped ? "working" : view.summary.id === worker ? "idle" : "needsAnswer";
    const turn = view.turns.at(-1);
    if (stopped && view.summary.id === worker) turn.state = interrupted.state;
    turn.items = next.events.filter(event => event.type === "item" && event.turn === turn.id)
      .map(event => event.item).filter(item => !gap || item.body.kind !== "fileChange");
  }
  return next;
}

for (const kind of ["assignment", "subagent"]) {
  const row = kind === "assignment" ? /^Piles/ : /^worker/;
  it(kind + " keeps a pending edit distinct from the lead's question after a focus switch", async () => {
    const directory = mkdtempSync(join(tmpdir(), "chirality-decline-"));
    try {
      writeFileSync(join(directory, peer), "Keep this file\n");
      const before = files(directory);
      const data = scene(kind, directory);
      const live = await open(data, directory, worker);
      expect(live.pending()).toEqual([[worker, "edit:1"], [lead, "question:1"]]);
      await click(nav().getByRole("button", { name: /^STUB\[lead\]/ }));
      expect(live.session.current()?.thread).toBe(lead);
      await click(within(screen.getByRole("dialog", { name: "Colour" })).getByRole("button", { name: /Blue/ }));
      expect(live.replay.answers).toEqual([{ request: "question:1", answer: { kind: "answers", answers: [["colour", "Blue"]] } }]);
      await live.play({ type: "resolved", request: "question:1" });
      expect(live.pending()).toEqual([[worker, "edit:1"]]);
      await click(nav().getByRole("button", { name: row }));
      expect(live.session.current()?.thread).toBe(worker);
      expect(main().getByText("Proposed patch")).toBeVisible();
      await click(within(screen.getByRole("dialog", { name: "Make these changes?" })).getByRole("button", { name: "Decline" }));
      expect(live.replay.answers.slice(1)).toEqual([{ request: "edit:1", answer: { kind: "decline" } }]);
      // Same public shape as a completed edit, even when Codex reports rejection.
      await live.play({ type: "resolved", request: "edit:1" }, patchEvent(directory, true));
      expect(live.pending()).toEqual([]);
      expect(live.interrupt).not.toHaveBeenCalled();
      expect(live.preview).not.toHaveBeenCalled();
      expect(live.active(lead).state.state).toBe("running");
      expect(files(directory)).toEqual(before);
      expect(main().getByText("Recorded patch · outcome unverified")).toBeVisible();
      expect(side().getByRole("table")).toHaveTextContent("hello");
      expect(side().getByText("Recorded patches · outcome unverified")).toBeVisible();
      const next = restored(data, false);
      live.unmount();
      const fresh = await open(next, directory, worker);
      expect(fresh.pending()).toEqual([]);
      expect(main().getByText("Recorded patch · outcome unverified")).toBeVisible();
      expect(side().getByRole("table")).toHaveTextContent("hello");
      expect(side().getByText("Recorded patches · outcome unverified")).toBeVisible();
      await click(side().getByRole("button", { name: "Preview" }));
      expect(side().getByText(/Not found/)).toBeVisible();
      expect(fresh.preview.mock.calls).toEqual([[project, join(directory, target)]]);
      expect(files(directory)).toEqual(before);
      expect(fresh.replay.answers).toEqual([]);
      fresh.unmount();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  for (const gap of [false, true]) {
    it(kind + " stops the addressed turn after an edit, returning with omitted history " + gap, async () => {
      const directory = mkdtempSync(join(tmpdir(), "chirality-stop-"));
      try {
        const file = join(directory, target);
        writeFileSync(join(directory, peer), "Keep this file\n");
        const before = files(directory);
        const data = scene(kind, directory);
        const live = await open(data, directory, lead);
        expect(screen.getByRole("dialog", { name: "Colour" })).toBeVisible();
        await click(nav().getByRole("button", { name: row }));
        expect(live.session.current()?.thread).toBe(worker);
        const approval = within(screen.getByRole("dialog", { name: "Make these changes?" }));
        expect(approval.getByText(/second\.txt/)).toBeVisible();
        expect(live.pending()).toEqual([[worker, "edit:1"], [lead, "question:1"]]);
        await click(approval.getByRole("button", { name: "Allow" }));
        expect(live.replay.answers).toEqual([{ request: "edit:1", answer: { kind: "allow" } }]);
        const approved = data.after.pending.find(p => p.id === live.replay.answers[0].request);
        expect(approved.thread).toBe(worker);
        expect(live.active(approved.thread).id).toBe("write-turn");
        const patch = approved.request.files[0];
        expect(patch).toEqual({ path: file, diff: "hello\n" });
        const progress = patchEvent(directory, true);
        await live.play({ type: "resolved", request: "edit:1" }, progress);
        expect(live.pending()).toEqual([[lead, "question:1"]]);
        expect(files(directory)).toEqual({ ...before, [target]: "hello\n" });
        expect(side().getByRole("table")).toHaveTextContent("hello");
        expect(side().getByText("Recorded patches · outcome unverified")).toBeVisible();
        // A later file is a separate observation from the recorded diff.
        writeFileSync(file, "hello\nLater edit\n");
        const finished = files(directory);
        await click(side().getByRole("button", { name: "Preview" }));
        expect(side().getByText(/Later edit/).textContent).toBe(finished[target]);
        expect(live.preview.mock.calls).toEqual([[project, file]]);
        await click(button("Scratchpad"));
        await click(button("Agent"));
        expect(live.interrupt).not.toHaveBeenCalled();
        await click(main().getByRole("button", { name: "Stop" }));
        expect(live.interrupt.mock.calls).toEqual([[worker]]);
        await live.play({ ...interrupted, thread: worker, turn: "write-turn" },
          { type: "item", thread: lead, turn: "lead-turn", item: {
            id: "lead-progress", done: true, body: { kind: "agentMessage", text: "Peer still working." },
          } });
        expect(main().getByText("Stopped")).toBeVisible();
        expect(live.active(lead).state.state).toBe("running");
        expect(live.active(worker).state.state).toBe("interrupted");
        expect(live.pending()).toEqual([[lead, "question:1"]]);
        expect(files(directory)).toEqual(finished);
        expect(live.replay.sent).toEqual([]);
        const next = restored(data, true, gap);
        live.unmount();

        const fresh = await open(next, directory, worker);
        expect(main().getByText("Stopped")).toBeVisible();
        expect(fresh.pending()).toEqual([[lead, "question:1"]]);
        if (gap) {
          expect(side().queryByRole("table")).toBeNull();
          expect(side().getByText("No recorded changes")).toBeVisible();
          await click(side().getByRole("tab", { name: "Preview" }));
          expect(side().getByText("No file to preview")).toBeVisible();
          expect(fresh.preview).not.toHaveBeenCalled();
        } else {
          const diff = side().getByRole("table");
          expect(diff).toHaveTextContent("hello");
          expect(diff).not.toHaveTextContent("Later edit");
          await click(side().getByRole("button", { name: "Preview" }));
          expect(side().getByText(/Later edit/).textContent).toBe(finished[target]);
        }
        expect(files(directory)).toEqual(finished);
        await click(nav().getByRole("button", { name: /^STUB\[lead\]/ }));
        expect(main().getByText("Peer still working.")).toBeVisible();
        expect(fresh.replay.answers).toEqual([]);
        expect(fresh.interrupt).not.toHaveBeenCalled();
        fresh.unmount();
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }
}
