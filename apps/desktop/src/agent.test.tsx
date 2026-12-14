import { StrictMode, useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { Event, Snapshot } from "@chirality/engine-ui";
import { codexAccount, engineData, ReplayTransport, settle, testHost } from "@chirality/engine-ui/testing";

import { AgentSession, type Selection, type Start } from "./agent";
import { AgentView } from "./App";
import { connect } from "./connect";

const account = { state: "signedIn", email: "visitor@example.invalid", plan: null } as const;
const signedIn = (s: Snapshot) => codexAccount(s, account);
const button = (name: string) => screen.getByRole("button", { name });
const user = () => userEvent.setup({ delay: null });
const note = () => screen.getByRole("textbox", { name: "Adjacent work" });

function Workspace({ session }: { session: AgentSession }) {
  const [visible, show] = useState(false);
  return <>
    <input aria-label="Adjacent work" />
    <button onClick={() => show(!visible)}>{visible ? "Hide" : "Open"}</button>
    <AgentView session={session} visible={visible} />
  </>;
}

function beside(start: Start) {
  const connect = vi.fn(async () => start);
  const subscribe = vi.spyOn(start.engine, "subscribe");
  const session = new AgentSession(connect);
  const result = render(<StrictMode><Workspace session={session} /></StrictMode>);
  return { ...result, session, connect, subscribe };
}

async function play(replay: ReplayTransport, until?: Event["type"]) {
  return act(async () => replay.play(e => e.type === until));
}

function storeOf(session: AgentSession) {
  const view = session.state();
  if (view.phase !== "ready") throw Error("Missing live session");
  return view.store;
}

it("reading before entry leaves the connection and an independent destination alone", async () => {
  const replay = new ReplayTransport(engineData("text_turn"));
  const { session, connect, subscribe } = beside({ engine: replay.client, host: testHost });
  const changed = vi.fn();
  const release = session.subscribe(changed);
  await user().type(note(), "Keep this");
  expect(session.current()).toBeNull();
  expect(session.state()).toEqual({ phase: "idle" });
  expect(changed).not.toHaveBeenCalled();
  expect(connect).not.toHaveBeenCalled();
  expect(subscribe).not.toHaveBeenCalled();
  release();
  await user().click(button("Open"));
  expect(button("Sign in")).toBeEnabled();
  expect(changed).not.toHaveBeenCalled();
});

it("simulates sign-in, cancel, failure, retry, folder selection, first reply and renewal over text_turn", async () => {
  const data = engineData("text_turn");
  const project = data.after.projects[0]!;
  const codex = data.before.harnesses.find(h => h.harness === "codex")!;
  const signing: Event = { type: "harness", state: { ...codex, account: { state: "signingIn", url: "https://example.invalid/sign-in" } } };
  const signed: Event = { type: "harness", state: { ...codex, account } };
  const expired: Event = { type: "harness", state: { ...codex, account: { state: "signedOut" } } };
  data.events.unshift(signing, expired, signing, signed);
  data.events.push(expired, signing, signed);
  const replay = new ReplayTransport(data);
  const pickFolder = vi.fn(async () => project.path);
  const openUrl = vi.fn(async () => {});
  const addProject = vi.fn(async () => {
    replay.play(e => e.type === "projects");
    return project;
  });
  const { session, subscribe, connect } = beside({
    engine: { ...replay.client, addProject }, host: { ...testHost, pickFolder, openUrl },
  });
  const u = user();
  await u.type(note(), "First");
  await u.click(button("Open"));
  await u.click(button("Sign in"));
  await play(replay, "harness");
  expect(button("Open sign-in page")).toBeVisible();
  const store = storeOf(session);
  await u.click(button("Hide"));
  await u.type(note(), " second");
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  await u.click(button("Open"));
  expect(storeOf(session)).toBe(store);
  expect(replay.calls).toEqual(["sign_in"]);
  expect(openUrl).not.toHaveBeenCalled();
  await u.click(button("Cancel"));
  await play(replay, "harness");
  expect(replay.calls).toEqual(["sign_in", "cancel_sign_in"]);
  replay.refuse.set("sign_in", { kind: "invalid", message: "Simulated outage" });
  await u.click(button("Sign in"));
  expect(screen.getByRole("alert")).toHaveTextContent("Simulated outage");
  replay.refuse.clear();
  await u.click(button("Sign in"));
  await play(replay, "harness");
  await u.click(button("Open sign-in page"));
  expect(openUrl).toHaveBeenCalledExactlyOnceWith("https://example.invalid/sign-in");
  await play(replay, "harness");
  await u.click(button("Choose folder"));
  expect(pickFolder).toHaveBeenCalledTimes(1);
  expect(addProject).toHaveBeenCalledExactlyOnceWith(project.path);
  expect(session.current()).toEqual({ project: project.id, thread: null });
  await u.type(within(screen.getByRole("main")).getByRole("textbox"), "STUB[[hello] go");
  await u.click(button("Send"));
  expect(replay.sent).toMatchObject([{ command: "start_thread", args: { project: project.id, message: { text: "STUB[hello] go" } } }]);
  const active = { project: project.id, thread: data.after.threads[0]!.id };
  expect(session.current()).toEqual(active);
  await play(replay, "turnEnded");
  expect(screen.getByText("Hello from the stub.")).toBeVisible();
  await play(replay, "harness");
  expect(session.current()).toBeNull();
  await u.click(button("Sign in"));
  await play(replay);
  expect(replay.calls).toEqual(["sign_in", "cancel_sign_in", "sign_in", "check_harness_updates", "sign_in", "check_harness_updates"]);
  expect(session.current()).toEqual(active);
  expect(screen.getByText("Hello from the stub.")).toBeVisible();
  expect(connect).toHaveBeenCalledTimes(1);
  expect(subscribe).toHaveBeenCalledTimes(1);
  expect(note()).toHaveValue("First second");
});

it("tracks the selected thread’s harness when the other account stays available", async () => {
  const data = engineData("assignment_cross_harness");
  const replay = new ReplayTransport(data, () => structuredClone(data.after));
  replay.play();
  const codex = data.after.harnesses.find(h => h.harness === "codex")!;
  const claude = data.after.harnesses.find(h => h.harness === "claudeCode")!;
  const first = data.after.threads.find(t => t.harness === "codex")!;
  const other = data.after.threads.find(t => t.harness === "claudeCode")!;
  const { session } = beside({ engine: replay.client, host: testHost, thread: first.id });
  await user().click(button("Open"));
  expect(session.current()?.thread).toBe(first.id);
  const expire = (state: typeof codex) =>
    act(() => replay.emit({ type: "harness", state: { ...state, account: { state: "signedOut" } } }));
  expire(codex);
  expect(session.current()).toBeNull();
  await act(() => storeOf(session).selectThread(other.id));
  expect(session.current()).toEqual({ project: other.project, thread: other.id });
  act(() => replay.emit({ type: "harness", state: codex }));
  expire(claude);
  expect(session.current()).toBeNull();
  act(() => replay.emit({ type: "harness", state: { ...claude, account } }));
  expect(session.current()?.thread).toBe(other.id);
  act(() => replay.emit({ type: "harness", state: { ...claude, install: { state: "notInstalled" } } }));
  expect(session.current()).toBeNull();
  expect(replay.sent).toEqual([]);
});

it("keeps the exact selection for similar names and reports removal from the live model", async () => {
  const data = engineData("text_turn");
  const project = data.after.projects[0]!;
  const thread = data.after.threads[0]!;
  const second = { ...project, id: "project-2", name: "project II", path: "/work/other" };
  const other = { ...thread, id: "other-thread", project: second.id };
  data.events = [
    { type: "projects", projects: [project, second] }, { type: "thread", thread }, { type: "thread", thread: other },
    { type: "threadRemoved", thread: thread.id }, { type: "projects", projects: [] },
  ];
  data.reads = [];
  const replay = new ReplayTransport(data, signedIn);
  const { session } = beside({ engine: replay.client, host: testHost, panel: "workflow" });
  const selections: Selection[] = [];
  session.subscribe(() => selections.push(session.current()));
  const u = user();
  await u.click(button("Open"));
  await play(replay, "thread");
  await play(replay, "thread");
  const nav = screen.getByRole("navigation", { name: "Projects" });
  const choices = within(nav).getAllByRole("button", { name: /Greeting/ });
  expect(choices).toHaveLength(2);
  await u.click(choices[1]!);
  expect(session.current()).toEqual({ project: second.id, thread: other.id });
  expect(choices[1]).toHaveAttribute("aria-current", "page");
  const previouslyChosen = session.current();
  await u.click(choices[0]!);
  expect(session.current()).toEqual({ project: project.id, thread: thread.id });
  expect(choices[0]).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("tab", { name: "Workflow", selected: true })).toBeVisible();
  await u.click(button("Hide"));
  await play(replay, "threadRemoved");
  expect(session.current()).toEqual({ project: project.id, thread: null });
  await u.click(button("Open"));
  expect(screen.queryAllByRole("button", { name: /Greeting/ })).toHaveLength(1);
  await play(replay);
  expect(session.current()).toBeNull();
  expect(selections.slice(-4)).toEqual([previouslyChosen, { project: project.id, thread: thread.id },
    { project: project.id, thread: null }, null]);
  expect(previouslyChosen).toEqual({ project: second.id, thread: other.id });
});

for (const name of ["interrupt", "question", "file_change"]) {
  for (const explicit of [false, true]) {
    it(name + (explicit ? " targets only an explicit action" : " stays pending through dismissal and unmount"), async () => {
      const data = engineData(name);
      const replay = new ReplayTransport(data, signedIn);
      const interrupt = vi.spyOn(replay.client, "interrupt");
      const { session, unmount, connect, subscribe } = beside({ engine: replay.client, host: testHost });
      const u = user();
      await u.type(note(), "Draft");
      await u.click(button("Open"));
      const store = storeOf(session);
      await play(replay, "thread");
      const thread = data.after.threads[0]!.id;
      await act(() => store.selectThread(thread));
      const event = await play(replay, name === "interrupt" ? "turnStarted" : "pending");
      if (name === "interrupt") expect(button("Stop")).toBeEnabled();
      else expect(screen.getByRole("dialog")).toBeVisible();
      if (name === "question") await u.type(screen.getByLabelText("Your answer"), "Violet");
      const prior = store.get().model!.snapshot.pending;
      await u.click(button("Hide"));
      expect(screen.queryByRole("navigation")).toBeNull();
      await u.type(note(), " two");
      for (const key of ["1", "Enter", "Escape"]) fireEvent.keyDown(document.body, { key });
      await u.click(button("Open"));
      expect(storeOf(session)).toBe(store);
      expect(store.get().model!.snapshot.pending).toEqual(prior);
      expect(session.current()).toEqual({ project: data.after.projects[0]!.id, thread });
      expect(connect).toHaveBeenCalledTimes(1);
      expect(subscribe).toHaveBeenCalledTimes(1);
      expect(note()).toHaveValue("Draft two");
      expect(replay.answers).toEqual([]);
      expect(replay.calls).toEqual(["check_harness_updates"]);
      if (name === "question") expect(screen.getByLabelText("Your answer")).toHaveValue("Violet");
      if (explicit) {
        if (name === "interrupt") {
          await u.click(button("Stop"));
          expect(interrupt).toHaveBeenCalledExactlyOnceWith(thread);
        } else {
          if (event?.type !== "pending") throw Error("Missing recorded request");
          await u.click(button(name === "question" ? "Answer" : "Decline"));
          const answer = name === "question" ? { kind: "answers", answers: [["colour", "Violet"]] } : { kind: "decline" };
          expect(replay.answers).toEqual([{ request: event.request.id, answer }]);
        }
      }
      unmount();
      await settle();
      expect(session.current()).toBeNull();
      expect(session.state().phase).toBe("idle");
      expect(replay.sent).toEqual([]);
      expect(replay.answers).toHaveLength(Number(explicit && name !== "interrupt"));
      expect(replay.calls).toEqual(["check_harness_updates", ...(explicit && name === "interrupt" ? ["interrupt"] : [])]);
    });
  }
}

it("keeps working after a failed start and retries the same connection only on request", async () => {
  const replay = new ReplayTransport(engineData("text_turn"));
  replay.refuse.set("snapshot", { kind: "unavailable", harness: "codex", message: "Unavailable" });
  const { connect, subscribe, session } = beside({ engine: replay.client, host: testHost });
  const u = user();
  await u.click(button("Open"));
  expect(screen.getByRole("alert")).toHaveTextContent("Unavailable");
  await u.click(button("Hide"));
  await u.type(note(), "Still usable");
  replay.refuse.clear();
  await u.click(button("Open"));
  expect(button("Try again")).toBeEnabled();
  expect(subscribe).toHaveBeenCalledTimes(1);
  await u.click(button("Try again"));
  expect(button("Sign in")).toBeVisible();
  expect(connect).toHaveBeenCalledTimes(1);
  expect(subscribe).toHaveBeenCalledTimes(2);
  await session.open();
  expect(subscribe).toHaveBeenCalledTimes(2);
  expect(note()).toHaveValue("Still usable");
});

it("can unmount during simulated sign-in without cancelling it", async () => {
  const data = engineData("text_turn");
  data.before = codexAccount(data.before, { state: "signingIn", url: "https://example.invalid/sign-in" });
  const replay = new ReplayTransport(data);
  const { unmount } = beside({ engine: replay.client, host: testHost });
  await user().click(button("Open"));
  expect(button("Cancel")).toBeVisible();
  unmount();
  await settle();
  expect(replay.calls).toEqual([]);
});

it("detaches the old store when a mounted view takes a new session", async () => {
  const previous = new ReplayTransport(engineData("text_turn"));
  const replacement = new ReplayTransport(engineData("text_turn"), signedIn);
  const nextSnapshot = vi.spyOn(replacement.client, "snapshot");
  const detach = vi.fn();
  const attach = vi.fn(async () => detach);
  const first = new AgentSession(async () => ({
    engine: { ...previous.client, subscribe: attach }, host: testHost,
  }));
  const next = new AgentSession(async () => ({ engine: replacement.client, host: testHost }));
  const view = render(<AgentView session={first} visible />);
  expect(await screen.findByRole("button", { name: "Sign in" })).toBeEnabled();
  view.rerender(<AgentView session={next} visible />);
  expect(await screen.findByRole("button", { name: "Choose folder" })).toBeEnabled();
  expect(detach).toHaveBeenCalledTimes(1);
  expect(first.state().phase).toBe("idle");
  expect(nextSnapshot).toHaveBeenCalledTimes(1);
  expect(storeOf(next).get().model!.snapshot.harnesses.find(h => h.harness === "codex")!.account).toEqual(account);
  view.unmount();
  await settle();
  expect(next.state().phase).toBe("idle");
  expect(previous.calls).toEqual([]);
  expect(replacement.calls).toEqual([]);
});

it("cannot infer a missing thread from a different thread in the same project", async () => {
  const data = engineData("text_turn");
  const replay = new ReplayTransport(data, signedIn);
  const { session } = beside({ engine: replay.client, host: testHost });
  await user().click(button("Open"));
  await play(replay, "thread");
  const project = data.after.projects[0]!.id;
  const thread = data.after.threads[0]!.id;
  const store = storeOf(session);
  await act(() => store.selectThread(thread));
  const chosen = session.current();
  expect(chosen).toEqual({ project, thread });
  await act(() => store.selectThread("unavailable"));
  expect(session.current()).toEqual({ project, thread: null });
  expect(chosen).toEqual({ project, thread });
  expect(replay.sent).toEqual([]);
});

it("selects the native client only inside the desktop", async () => {
  const { tauriEngine, tauriHost } = await import("@chirality/engine-ui/tauri");
  vi.stubGlobal("__TAURI_INTERNALS__", {});
  try {
    expect(await connect()).toEqual({ engine: tauriEngine, host: tauriHost });
  } finally {
    vi.unstubAllGlobals();
  }
  history.replaceState(null, "", "/");
  expect((await connect()).project).toBeDefined();
});

it("opens the requested history and preview from an Engine scene", async () => {
  history.replaceState(null, "", "/?scene=diff");
  const session = new AgentSession(connect);
  render(<AgentView session={session} visible />);
  const nav = await screen.findByRole("navigation");
  expect(nav.querySelector("[aria-current=page]")).toBeVisible();
  const panel = screen.getByRole("complementary", { name: "Side panel" });
  expect(within(panel).getByRole("tab", { name: /Changes/, selected: true })).toBeVisible();
  expect(session.current()?.thread).toBeTruthy();
});

function pending<T>() {
  let resolve!: (result: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

for (const point of ["connect", "snapshot", "read", "rejection"]) {
  it("does not let a late " + point + " replace a new session after unmount", async () => {
    const data = engineData("text_turn");
    const previous = new ReplayTransport(data, signedIn);
    const next = new ReplayTransport(engineData("text_turn"));
    const nextSnapshot = vi.spyOn(next.client, "snapshot");
    const wait = pending<void>();
    const stop = vi.fn();
    const subscribe = vi.fn(async () => stop);
    const snapshot = vi.fn(async () => {
      if (point === "snapshot" || point === "rejection") await wait.promise;
      return signedIn(data.after);
    });
    const readThread = vi.fn(async () => {
      await wait.promise;
      return data.reads[0]!.view;
    });
    const connect = vi.fn<() => Promise<Start>>()
      .mockImplementationOnce(async () => {
        if (point === "connect") await wait.promise;
        return { engine: { ...previous.client, snapshot, subscribe, readThread }, host: testHost, thread: data.after.threads[0]!.id };
      })
      .mockResolvedValue({ engine: next.client, host: testHost });
    const session = new AgentSession(connect);
    const old = render(<AgentView session={session} visible />);
    await settle();
    expect(session.state().phase).toEqual("starting");
    await session.open();
    expect(connect).toHaveBeenCalledTimes(1);
    expect(readThread).toHaveBeenCalledTimes(Number(point === "read"));
    old.unmount();
    await settle();
    expect(stop).toHaveBeenCalledTimes(Number(point !== "connect"));
    render(<AgentView session={session} visible />);
    await settle();
    const current = storeOf(session);
    expect(nextSnapshot).toHaveBeenCalledTimes(1);
    expect(current.get().model!.snapshot.harnesses.find(h => h.harness === "codex")!.account.state).toBe("signedOut");
    if (point === "rejection") wait.reject(new Error("Previous session failed"));
    else wait.resolve();
    await settle();
    expect(storeOf(session)).toBe(current);
    expect(session.current()).toBeNull();
    expect(button("Sign in")).toBeVisible();
    expect(subscribe).toHaveBeenCalledTimes(Number(point !== "connect"));
    expect(readThread).toHaveBeenCalledTimes(Number(point === "read"));
  });
}

it("keeps a recorded file preview and draft across a return to the project", async () => {
  const replay = new ReplayTransport(engineData("file_change"), signedIn);
  const { session } = beside({ engine: replay.client, host: testHost });
  const u = user();
  await u.click(button("Open"));
  const first = await play(replay, "thread");
  if (first?.type !== "thread") throw Error("No recorded thread");
  await act(() => storeOf(session).selectThread(first.thread.id));
  await play(replay, "pending");
  await u.click(button("Allow"));
  await play(replay);
  await u.click(screen.getByRole("button", { name: /hello\.txt/ }));
  await u.click(screen.getByRole("tab", { name: "Preview" }));
  const draft = () => within(screen.getByRole("main")).getByRole("textbox");
  await u.type(draft(), "Check next");
  await u.click(button("Hide"));
  expect(screen.queryByRole("complementary")).toBeNull();
  await u.click(button("Open"));
  const panel = within(screen.getByRole("complementary", { name: "Side panel" }));
  expect(panel.getByRole("tab", { name: "Preview", selected: true })).toBeVisible();
  expect(panel.getByText("hello")).toBeVisible();
  expect(replay.reads.every(path => path.endsWith("hello.txt"))).toBe(true);
  expect(replay.reads.length).toBeGreaterThan(0);
  expect(draft()).toHaveValue("Check next");
  expect(replay.sent).toHaveLength(0);
});
