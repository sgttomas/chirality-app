import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { codexAccount, engineData, ReplayTransport, settle, testHost } from "@chirality/engine-ui/testing";
import { AgentSession } from "./agent";
import { AgentView } from "./App";

afterEach(() => vi.restoreAllMocks());

async function launch(name: string) {
  const data = engineData(name);
  const replay = new ReplayTransport(data, signedIn);
  const notify = vi.fn(async () => {});
  const mark = vi.spyOn(replay.client, "markRead");
  const listen = vi.spyOn(replay.client, "subscribe");
  const connect = vi.fn(async () => ({ engine: replay.client, host: { ...testHost, notify } }));
  const session = new AgentSession(connect);
  const panels = (visible: boolean) => <StrictMode><AgentView session={session} visible={visible} /></StrictMode>;
  document.title = "Access plan";
  const view = render(panels(true));
  await settle();
  expect(connect).toHaveBeenCalledTimes(1);
  expect(listen).toHaveBeenCalledTimes(1);
  const active = session.state();
  if (active.phase !== "ready") throw Error("No active session");
  const first = await act(async () => replay.play(event => event.type === "thread"));
  if (first?.type !== "thread") throw Error("No recorded thread");
  await act(() => active.store.selectThread(first.thread.id));
  expect(document.title).toMatch(/Running/);
  return { replay, notify, mark, session, store: active.store, thread: first.thread.id,
    show: (visible: boolean) => view.rerender(panels(visible)), unmount: view.unmount };
}

for (const [name, message] of [["question", "Has a question"], ["file_change", "Needs your approval"]]) {
  it("announces a hidden " + name + " without marking it read or activating its shortcut", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const { replay, notify, mark, thread, show, unmount } = await launch(name);
    show(false);
    await act(async () => void replay.play(event => event.type === "thread"));
    expect(notify).toHaveBeenCalledExactlyOnceWith("New thread", message);
    expect(document.title).toBe("Access plan");
    expect(mark).not.toHaveBeenCalled();
    for (const key of ["1", "Enter", "Escape"]) fireEvent.keyDown(document.body, { key });
    expect(replay.answers).toEqual([]);
    expect(replay.calls).toEqual(["check_harness_updates"]);
    show(true);
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(mark).toHaveBeenCalledExactlyOnceWith(thread);
    expect(notify).toHaveBeenCalledTimes(1);
    show(false);
    show(true);
    expect(mark).toHaveBeenCalledTimes(1);
    unmount();
    await settle();
    expect(document.title).toBe("Access plan");
  });
}

it("returns the title to the adjacent work when a turn completes in the background", async () => {
  const { notify, show, replay, mark } = await launch("text_turn");
  show(false);
  await act(async () => void replay.play());
  expect(document.title).toBe("Access plan");
  expect(notify).toHaveBeenCalledExactlyOnceWith("New thread", "Finished");
  expect(mark).not.toHaveBeenCalled();
  show(true);
  expect(document.title).toContain("Greeting");
  expect(mark).not.toHaveBeenCalled();
});

it("does not acknowledge a different or missing destination when the panels return", async () => {
  const { replay, mark, show, store, session } = await launch("question");
  show(false);
  await act(async () => void replay.play(event => event.type === "thread"));
  await act(() => store.selectProject("no-such-project"));
  expect(session.current()).toBeNull();
  show(true);
  expect(mark).not.toHaveBeenCalled();
});

it("preserves visible client notices and delivers read receipts exactly once", async () => {
  vi.spyOn(document, "hasFocus").mockReturnValue(false);
  const { replay, notify, mark, thread } = await launch("file_change");
  await act(async () => void replay.play(event => event.type === "thread"));
  expect(mark).toHaveBeenCalledExactlyOnceWith(thread);
  expect(notify).toHaveBeenCalledExactlyOnceWith("New thread", "Needs your approval");
});

it("does not retry a declined read receipt when a hidden thread returns", async () => {
  const { replay, mark, show, store } = await launch("question");
  expect(await Promise.resolve(store.engine)).toBe(store.engine);
  show(false);
  await act(async () => void replay.play(event => event.type === "thread"));
  mark.mockRejectedValueOnce(new Error("unavailable"));
  show(true);
  await settle();
  show(false);
  show(true);
  expect(mark).toHaveBeenCalledTimes(1);
});

it("moves visibility to a second session that was already waiting for an answer", async () => {
  const first = new ReplayTransport(engineData("text_turn"), signedIn);
  const second = new ReplayTransport(engineData("question"), signedIn);
  const old = new AgentSession(async () => ({ engine: first.client, host: testHost }));
  const next = new AgentSession(async () => ({ engine: second.client, host: testHost }));
  const mark = vi.spyOn(second.client, "markRead");
  const view = render(<AgentView session={old} visible />);
  await settle();
  await next.open();
  const state = next.state();
  if (state.phase !== "ready") throw Error("Second session unavailable");
  const start = second.play(event => event.type === "thread");
  if (start?.type !== "thread") throw Error("Missing recorded thread");
  await state.store.selectThread(start.thread.id);
  second.play(event => event.type === "thread");
  expect(mark).not.toHaveBeenCalled();
  view.rerender(<AgentView session={next} visible />);
  await settle();
  expect(screen.getByRole("dialog", { name: "Colour" })).toBeVisible();
  expect(mark).toHaveBeenCalledExactlyOnceWith(start.thread.id);
  expect(old.state().phase).toBe("idle");
  expect(second.answers).toEqual([]);
  expect(first.calls).toEqual([]);
});

function signedIn(snapshot: import("@chirality/engine-ui").Snapshot) {
  return codexAccount(snapshot, { state: "signedIn" as const, email: null, plan: null });
}
