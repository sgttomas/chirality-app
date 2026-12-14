import { StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { codexAccount, engineData, ReplayTransport, testHost } from "@chirality/engine-ui/testing";

import { AgentSession } from "../agent";
import { Study } from "./Study";
import { asPair } from "./Scratchpad";

const field = (name: string) => screen.getByRole("textbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const write = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const click = (name: string) => fireEvent.click(button(name));
const inputs = () => screen.getAllByRole("textbox").map(node => (node as HTMLTextAreaElement).value);
const open = (session: AgentSession) => render(<StrictMode><Study session={session} /></StrictMode>);
const first = "The room was quiet.";
const second = "I heard the train.";
const relation = "Just before the station";

function begin() {
  write("Account A", first);
  write("Account B", second);
  write("Relationship", relation);
}

afterEach(() => vi.restoreAllMocks());

it("compares a reversed pair, restores a variation and discards without losing current edits", () => {
  const connect = vi.fn();
  const session = new AgentSession(connect);
  open(session);
  expect(session.current()).toBeNull();
  expect(document.title).toBe("Scratchpad · Chirality");
  expect(session.state().phase).toBe("idle");
  expect(button("Try a variation")).toBeDisabled();
  write("Account A", "One");
  expect(button("Try a variation")).toBeDisabled();
  write("Account B", " ");
  expect(button("Try a variation")).toBeDisabled();
  begin();
  click("Reverse order");
  expect(inputs()).toEqual([second, first, relation]);
  click("Try a variation");
  const preview = screen.getByRole("region", { name: "Variation" });
  for (const field of screen.getAllByRole("textbox")) {
    expect(field).toHaveAttribute("autocomplete", "off");
    expect(field).toHaveAttribute("spellcheck", "false");
  }
  expect(within(preview).getAllByRole("blockquote").map(node => node.textContent)).toEqual(["B" + second, "A" + first]);
  expect(field("Alternative relationship")).toHaveFocus();
  expect(button("Try a variation")).toBeDisabled();
  expect(screen.queryByRole("status")).toBeNull();
  write("Alternative relationship", "After the train left");
  write("Account A", "The clock stopped.");
  write("Relationship", "During the storm");
  click("Reverse order");
  expect(screen.getByRole("status")).toHaveTextContent("Based on an earlier version");
  expect(within(preview).getByText(first)).toBeVisible();
  expect(field("Alternative relationship")).toHaveValue("After the train left");
  click("Restore");
  expect(field("Alternative relationship")).toHaveValue(relation);
  write("Alternative relationship", "");
  expect(field("Alternative relationship")).toHaveValue("");
  click("Discard");
  expect(field("Relationship")).toHaveFocus();
  expect(screen.queryByRole("region")).toBeNull();
  expect(inputs()).toEqual(["The clock stopped.", second, "During the storm"]);
  click("Withdraw relationship");
  expect(inputs()).toEqual(["The clock stopped.", second, ""]);
  expect(connect).not.toHaveBeenCalled();
});

it("keeps independent copies, changes one in place, and relaunches with no saved comparison or preference", () => {
  localStorage.setItem("chirality.theme", "dark");
  sessionStorage.setItem("prior", "unrelated");
  const before = [JSON.stringify(localStorage), JSON.stringify(sessionStorage)];
  const writes = vi.spyOn(Storage.prototype, "setItem");
  const connect = vi.fn();
  const current = open(new AgentSession(connect));
  begin();
  click("Withdraw relationship");
  click("Try a variation");
  expect(field("Alternative relationship")).toHaveValue("");
  write("Alternative relationship", "Discard me");
  click("Restore");
  expect(field("Alternative relationship")).toHaveValue("");
  write("Alternative relationship", "A different hour");
  write("Account B", "New observation");
  click("Keep a copy");
  const original = screen.getByRole("region", { name: "Kept copy" });
  expect(field("Relationship")).toHaveFocus();
  expect(field("Relationship in kept copy")).toHaveAttribute("spellcheck", "false");
  expect(within(original).getByText(second)).toBeVisible();
  expect(field("Relationship in kept copy")).toHaveValue("A different hour");
  write("Relationship in kept copy", "A second time");
  expect(inputs()).toEqual([first, "New observation", "", "A second time"]);
  click("Try a variation");
  click("Keep a copy");
  expect(inputs()).toEqual([first, "New observation", "", "", "A second time"]);
  fireEvent.click(within(original).getByRole("button", { name: "Remove copy" }));
  expect(inputs()).toEqual([first, "New observation", "", ""]);
  write("Relationship", "Same station");
  current.unmount();
  open(new AgentSession(connect));
  expect(inputs()).toEqual(["", "", ""]);
  expect(screen.queryByRole("region")).toBeNull();
  expect(connect).not.toHaveBeenCalled();
  expect(writes).not.toHaveBeenCalled();
  expect([JSON.stringify(localStorage), JSON.stringify(sessionStorage)]).toEqual(before);
});

it("continues through a simulated connection failure without rebuilding either the work or the proposal", async () => {
  const replay = new ReplayTransport(engineData("text_turn"));
  replay.refuse.set("snapshot", { kind: "unavailable", harness: "codex", message: "No supplier" });
  const factory = vi.fn(async () => ({ engine: replay.client, host: testHost }));
  const u = userEvent.setup({ delay: null });
  open(new AgentSession(factory));
  begin();
  click("Try a variation");
  write("Alternative relationship", "Possibly later");
  const a = field("Account A");
  await u.click(button("Agent"));
  expect(screen.getByRole("alert")).toHaveTextContent("No supplier");
  expect(a).not.toBeVisible();
  await u.click(button("Scratchpad"));
  expect(field("Account A")).toBe(a);
  expect(field("Alternative relationship")).toHaveValue("Possibly later");
  await u.type(a, " Changed");
  click("Discard");
  expect(inputs()).toEqual([first + " Changed", second, relation]);
  expect(factory).toHaveBeenCalledTimes(1);
  expect(replay.sent).toHaveLength(0);
  expect(replay.calls).toEqual([]);
});

it("keeps the first control responsive while a supplier has not answered", async () => {
  const session = new AgentSession(() => new Promise(() => {}));
  open(session);
  const u = userEvent.setup({ delay: null });
  await u.click(button("Agent"));
  expect(session.state().phase).toBe("starting");
  await u.click(button("Scratchpad"));
  begin();
  expect(inputs()).toEqual([first, second, relation]);
  expect(session.current()).toBeNull();
});

for (const name of ["interrupt", "question", "file_change"]) {
  it("keeps the direct entry independent during a recorded " + name, async () => {
    const data = engineData(name);
    const replay = new ReplayTransport(data, s => codexAccount(s, { state: "signedIn", email: "reader@example.invalid", plan: null }));
    const session = new AgentSession(async () => ({ engine: replay.client, host: testHost, panel: "workflow" }));
    const u = userEvent.setup({ delay: null });
    const { unmount } = open(session);
    begin();
    await u.click(button("Agent"));
    await act(async () => void replay.play(e => e.type === "thread"));
    const active = session.state();
    if (active.phase !== "ready") throw Error("Missing session");
    const thread = data.after.threads[0]!.id;
    await act(() => active.store.selectThread(thread));
    await act(async () => void replay.play(e => e.type === (name === "interrupt" ? "turnStarted" : "pending")));
    expect(screen.getByRole("navigation", { name: "Projects" })).toBeVisible();
    expect(screen.getByRole("main")).toBeVisible();
    expect(screen.getByRole("complementary", { name: "Side panel" })).toBeVisible();
    const pending = active.store.get().model!.snapshot.pending;
    expect(document.title).not.toBe("Scratchpad · Chirality");
    await u.click(button("Scratchpad"));
    expect(document.title).toBe("Scratchpad · Chirality");
    expect(button("Agent")).toHaveAttribute("title", "Return to conversation");
    for (const key of ["1", "Enter", "Escape"]) fireEvent.keyDown(document.body, { key });
    write("Relationship", "Something changed");
    click("Reverse order");
    await u.click(button("Agent"));
    expect(session.state()).toBe(active);
    expect(session.current()).toEqual({ project: data.after.projects[0]!.id, thread });
    expect(active.store.get().model!.snapshot.pending).toEqual(pending);
    if (name === "interrupt") expect(button("Stop")).toBeVisible();
    else expect(screen.getByRole("dialog")).toBeVisible();
    await u.click(button("Scratchpad"));
    expect(inputs()).toEqual([second, first, "Something changed"]);
    unmount();
    expect(replay.calls).toEqual(["check_harness_updates"]);
    expect(replay.sent).toEqual([]);
    expect(replay.answers).toEqual([]);
  });
}

it("rejects a single item where two accounts are required", () => {
  expect(() => asPair({ kind: "item", id: "solo", text: "" })).toThrow(/pair of accounts/);
});

for (const failure of ["snapshot", "pending"]) {
  it("isolates an undrawable simulated " + failure + " from all direct work and allows recovery", async () => {
    // Deliberately violate the typed Engine contract at render, after startup has resolved.
    const data = engineData("question");
    const replay = new ReplayTransport(data, s => {
      if (failure === "snapshot") return { ...s, harnesses: undefined } as never;
      return codexAccount(s, { state: "signedIn", email: null, plan: null });
    });
    const replacement = new ReplayTransport(engineData("text_turn"));
    const connect = vi.fn()
      .mockResolvedValueOnce({ engine: replay.client, host: testHost })
      .mockResolvedValueOnce({ engine: replacement.client, host: testHost });
    const session = new AgentSession(connect);
    const u = userEvent.setup({ delay: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
    open(session);
    begin();
    const original = field("Account A");
    click("Try a variation");
    write("Alternative relationship", "First interpretation");
    click("Keep a copy");
    click("Try a variation");
    write("Alternative relationship", "Tentative interpretation");
    if (failure === "pending") {
      await u.click(button("Agent"));
      await act(async () => void replay.play(event => event.type === "thread"));
      const active = session.state();
      if (active.phase !== "ready") throw Error("Expected an active session");
      await act(() => active.store.selectThread(data.after.threads[0]!.id));
      await u.click(button("Scratchpad"));
      const event = data.events.find(e => e.type === "pending")!;
      Object.assign(event.request, { request: null });
      await act(async () => void replay.play(e => e.type === "pending"));
    }
    await u.click(button("Agent"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Agent view unavailable");
    expect(document.title).not.toBe("Scratchpad · Chirality");
    click("Scratchpad");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field("Account A")).toBe(original);
    expect(inputs()).toEqual([first, second, relation, "Tentative interpretation", "First interpretation"]);
    await u.type(original, " Later");
    await u.click(button("Agent"));
    expect(connect).toHaveBeenCalledTimes(1);
    await u.click(button("Try again"));
    expect(button("Sign in")).toBeVisible();
    expect(connect).toHaveBeenCalledTimes(2);
    click("Scratchpad");
    expect(inputs()).toEqual([first + " Later", second, relation, "Tentative interpretation", "First interpretation"]);
    expect(replay.calls).toEqual(failure === "pending" ? ["check_harness_updates"] : []);
    expect(replay.sent).toEqual([]);
    expect(replay.answers).toEqual([]);
  });
}
