import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { remembered, type Host } from "@chirality/engine-ui";
import { codexAccount, engineData, ReplayTransport, testHost, type EngineData } from "@chirality/engine-ui/testing";

import { AgentSession } from "../agent";
import { Study } from "./Study";

// IDs in the pinned thread_refs, fork, assignment and subagent recordings, independent of title and order.
const id = (index: number) => "00000000-0000-0000-0000-" + String(index).padStart(12, "0");
const account = { state: "signedIn", email: null, plan: null } as const;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const main = () => within(screen.getByRole("main"));
const nav = () => within(screen.getByRole("navigation", { name: "Projects" }));
const click = async (target: HTMLElement) => { await act(async () => { fireEvent.click(target); }); };

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

// Start a fresh client at the final public snapshot. Additional events below are labelled variations.
function replayAfter(data: EngineData) {
  const replay = new ReplayTransport(data, () => codexAccount(structuredClone(data.after), account));
  replay.play();
  return replay;
}

async function open(replay: ReplayTransport, thread: string, host: Host = testHost) {
  const session = new AgentSession(async () => ({ engine: replay.client, host, thread }));
  const view = render(<Study session={session} />);
  await click(button("Agent"));
  expect(await screen.findByRole("navigation", { name: "Projects" })).toBeVisible();
  expect(session.current()?.thread).toBe(thread);
  return { ...view, session };
}

it("addresses the recorded deck with an attachment, another project's mention and the chosen controls", async () => {
  const recording = engineData("thread_refs");
  const replay = replayAfter(recording);
  const file = "/work/run/project/clearance.csv";
  const photo = "/work/run/project/layout.png";
  const pickFiles = vi.fn(async () => [file, photo]);
  const { session, unmount } = await open(replay, id(22), { ...testHost, pickFiles });
  expect(session.current()).toEqual({ project: "project-3", thread: id(22) });
  expect(main().getByText("Both threads are referenced.")).toBeVisible();
  expect(main().queryByTitle("Harness")).toBeNull();
  const user = userEvent.setup({ delay: null });
  const composer = main().getByRole("textbox");
  await user.type(composer, "Check @Steel");
  await user.click(within(screen.getByRole("group", { name: "other" })).getByRole("option", { name: /Steel estimate/ }));
  await click(button("Attach files"));
  expect(pickFiles).toHaveBeenCalledOnce();
  await click(button("New thread in yard"));
  expect(session.current()).toEqual({ project: "project-2", thread: null });
  expect(main().getByRole("textbox")).toHaveValue("");
  expect(main().queryByText("clearance.csv")).toBeNull();
  await click(nav().getByRole("button", { name: /^Deck survey/ }));
  expect(main().getByRole("textbox")).toHaveValue("Check @Steel estimate ");
  const settings = { values: { model: "gpt-6.2-astra", effort: "high" }, access: "readOnly" };
  for (const [title, option] of [["Model", /^GPT-6.2-Astra$/], ["Reasoning", /^High$/], ["Access", /^Read only/]] as const) {
    await click(main().getByTitle(title));
    await click(screen.getByRole("option", { name: option }));
  }
  await click(button("Scratchpad"));
  await click(button("Agent"));
  expect(replay.sent).toEqual([]);
  await click(button("Send"));
  expect(replay.sent).toEqual([{ command: "send", args: {
    thread: id(22), settings,
    message: { text: "Check @Steel estimate", attachments: [{ kind: "file", path: file }, { kind: "image", path: photo }],
      workflow: null, threads: [{ thread: id(6), title: "Steel estimate" }] },
  } }]);
  expect(remembered()).toEqual(settings);
  unmount();

  // No new supplier history is in this recording. Its last confirmed settings still govern on return.
  const restored = await open(replayAfter(recording), id(22));
  expect(restored.session.current()?.project).toBe("project-3");
  expect(main().getByTitle("Model")).toHaveTextContent("GPT-6.2-Sol");
  expect(main().getByTitle("Reasoning")).toHaveTextContent("Low");
  expect(main().getByTitle("Access")).toHaveTextContent("Ask");
  expect(main().getByRole("textbox")).toHaveValue("");
  await click(button("New thread in yard"));
  expect(main().getByTitle("Model")).toHaveTextContent("GPT-6.2-Astra");
  expect(main().getByTitle("Reasoning")).toHaveTextContent("High");
  expect(main().getByTitle("Access")).toHaveTextContent("Read only");
});

it("forks through the indicated turn, follows its parent, and returns to the two-turn thread", async () => {
  const data = engineData("fork");
  const branch = data.reads.find(read => read.view.summary.id === id(9))!.view;
  const parent = data.reads.find(read => read.view.summary.id === id(2))!.view;
  expect(branch.summary.forkedFrom).toBe(id(2));
  expect(branch.turns).toEqual(parent.turns.slice(0, 1));
  const replay = replayAfter(data);
  // The transport has no fork answer. Return the recorded branch and its original thread event.
  const fork = vi.spyOn(replay.client, "fork").mockImplementation(async () => {
    data.events.push({ type: "thread", thread: branch.summary });
    replay.play();
    return branch.summary.id;
  });
  const { session } = await open(replay, id(2));
  expect(main().getByText("Two.")).toBeVisible();
  await click(main().getAllByRole("button", { name: "Fork" })[0]);
  expect(fork.mock.calls).toEqual([[id(2), id(3)]]);
  expect(session.current()).toEqual({ project: "project-1", thread: id(9) });
  expect(main().getByText("One.")).toBeVisible();
  expect(main().queryByText("Two.")).toBeNull();
  await click(main().getByRole("button", { name: "STUB[one] go" }));
  expect(session.current()?.thread).toBe(id(2));
  expect(main().getByText("Two.")).toBeVisible();
  expect(replay.sent).toEqual([]);
});

const parentButton = () => screen.getByRole("main").querySelector<HTMLButtonElement>(".conv-parent")!;
const sender = (message: string) => main().getByText(message).closest(".msg-from")!.querySelector("button")!;

it("follows the recorded assignment and report, distinguishing the person's own message", async () => {
  const replay = replayAfter(engineData("assignment"));
  const { session } = await open(replay, id(2));
  const mine = main().getByText("STUB[lead] Assign the piles.", { selector: ".msg-user-text" });
  expect(mine.closest(".msg-from")).toBeNull();
  const report = sender("The piles are within tolerance. STUB[heard]");
  expect(report).toHaveTextContent("Piles");
  await click(report);
  expect(session.current()?.thread).toBe(id(5));
  for (const message of ["STUB[worker] Check the pile lengths.", "STUB[more] One more look at pile 4."]) {
    expect(sender(message)).toHaveTextContent("STUB[lead] Assign the piles.");
    await click(sender(message));
    expect(session.current()?.thread).toBe(id(2));
    await click(main().getByRole("button", { name: "Assigned Piles" }));
    expect(session.current()?.thread).toBe(id(5));
  }
  await click(parentButton());
  expect(session.current()?.thread).toBe(id(2));
  expect(replay.sent).toEqual([]);
});

// Add a forwarding peer with the same title as the assigner. Only the second message comes from it.
async function followForwarder(fault: "sender" | "parent" | null) {
  const data = engineData("assignment");
  const leader = data.after.threads.find(t => t.id === id(2))!;
  const peer = { ...leader, id: "forwarder", status: { state: "working" } as const };
  const worker = data.after.threads.find(t => t.id === id(5))!;
  const view = data.reads.find(read => read.view.summary.id === worker.id)!.view;
  data.after.threads.unshift(peer);
  data.reads.push({ afterEvents: data.events.length, view: { summary: peer, seq: data.after.seq, turns: [] } });
  const later = view.turns[1]!.items[0]!.body;
  if (later.kind !== "userMessage" || !later.from) throw Error("Expected a further message");
  later.from.thread = fault === "sender" ? leader.id : peer.id;
  if (fault === "parent") view.summary.assignedBy = worker.assignedBy = peer.id;
  const replay = replayAfter(data);
  const { session, unmount } = await open(replay, id(5));
  const routes = [];
  for (const target of [() => sender("STUB[worker] Check the pile lengths."),
    () => sender("STUB[more] One more look at pile 4."), parentButton]) {
    const link = target();
    expect(link).toHaveTextContent(leader.title!);
    await click(link);
    routes.push(session.current()?.thread);
    await click(nav().getByRole("button", { name: /^Piles/ }));
  }
  expect(replay.sent).toEqual([]);
  unmount();
  return routes;
}

it("compares the assigner and the actual sender by destination when names coincide", async () => {
  const expected = [id(2), "forwarder", id(2)];
  expect(await followForwarder(null)).toEqual(expected);
  expect(await followForwarder("sender")).toEqual([id(2), id(2), id(2)]);
  expect(await followForwarder("parent")).toEqual([id(2), "forwarder", "forwarder"]);
});

it("follows a nested subagent back through each actual parent without a person-to-subagent composer", async () => {
  const data = engineData("subagent");
  const replay = replayAfter(data);
  const { session } = await open(replay, id(2));
  await click(main().getByRole("button", { name: /^Started worker/ }));
  expect(session.current()?.thread).toBe(id(5));
  expect(main().queryByRole("textbox")).toBeNull();
  expect(main().queryByRole("button", { name: "Fork" })).toBeNull();
  await click(main().getByRole("button", { name: /^Started inner/ }));
  expect(session.current()?.thread).toBe(id(7));
  expect(main().queryByRole("button", { name: "Send" })).toBeNull();
  for (const parent of [id(5), id(2)]) {
    await click(parentButton());
    expect(session.current()?.thread).toBe(parent);
  }
  expect(main().getByRole("textbox")).toBeVisible();
  expect(replay.sent).toEqual([]);
});
