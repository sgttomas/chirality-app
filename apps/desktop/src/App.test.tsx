// The Chirality App over what the real engine emitted from recorded Codex,
// Claude Code and Antigravity sessions.
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { createEngineClient, describeError, Store } from "@chirality/engine-ui";
import { codexAccount, engineData, mount, ReplayTransport, settle, testHost } from "@chirality/engine-ui/testing";

import { App, Root } from "./App";

const signedIn = (name: string) =>
  new ReplayTransport(engineData(name), (s) => codexAccount(s, { state: "signedIn", email: "person@example.com", plan: null }));

/** Mounts the app over a recording and follows its first thread from its start. */
async function open(name: string, transport = signedIn(name)) {
  const mounted = await mount(transport.client, <App />);
  const first = await act(async () => transport.play((e) => e.type === "thread"));
  if (first?.type !== "thread") throw new Error("no thread");
  await act(() => mounted.store.selectThread(first.thread.id));
  await settle();
  return { engine: transport, ...mounted };
}

beforeEach(() => localStorage.clear());

describe("the Chirality App", () => {
  it("starts with first use and managed harness install actions when no harness is installed", async () => {
    const engine = new ReplayTransport(engineData("claudeCode_lifecycle"));
    await mount(engine.client, <App />);
    expect(screen.getByRole("heading", { name: "Chirality" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Harnesses" });
    expect(within(list).getByText("Codex")).toBeInTheDocument();
    expect(within(list).getByText("Antigravity")).toBeInTheDocument();
    expect(within(list).getByText("Claude Code")).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: "Install Codex" })).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: "Install Antigravity" })).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: "Install Claude Code" })).toBeInTheDocument();
  });

  it("offers sign in on first use while Codex is ready and signed out", async () => {
    await mount(new ReplayTransport(engineData("text_turn")).client, <App />);
    expect(screen.getByRole("heading", { name: "Chirality" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("shows the navigator, the conversation and the side panel with the thread's change", async () => {
    const { engine } = await open("file_change");
    await act(async () => void engine.play((e) => e.type === "pending"));
    await settle();
    await userEvent.click(within(screen.getByRole("dialog", { name: "Make these changes?" })).getByRole("button", { name: "Allow" }));
    await act(async () => void engine.play());
    await settle();
    expect(screen.getByRole("navigation", { name: "Projects" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /hello\.txt/ }));
    const panel = screen.getByRole("complementary", { name: "Side panel" });
    expect(within(panel).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Changes1", "Workflow", "Preview"]);
    await userEvent.click(within(panel).getByRole("tab", { name: "Preview" }));
    await settle();
    expect(within(panel).getByText("hello")).toBeInTheDocument();
  });

  it("shows the workflow a message carried", async () => {
    const { engine } = await open("workflow_turn");
    await act(async () => void engine.play());
    await settle();
    expect(screen.getByText("estimate")).toBeInTheDocument();
  });

  it("runs and forks a Claude Code thread without Codex installed", async () => {
    const { engine, store } = await open("claudeCode_fork", new ReplayTransport(engineData("claudeCode_fork")));
    // Replay both turns before the recorded fork event.
    await act(async () => void engine.play((e) => e.type === "turnEnded"));
    await act(async () => void engine.play((e) => e.type === "turnEnded"));
    await settle();
    const forkButtons = screen.getAllByRole("button", { name: /Fork/i });
    await userEvent.click(forkButtons[0]!);
    await settle();
    const threads = store.get().model?.snapshot.threads ?? [];
    expect(threads.some((t) => t.harness === "claudeCode" && t.forkedFrom !== null)).toBe(true);
  });

  it("shows queued sends on an Antigravity thread without mid-turn steer", async () => {
    const { engine } = await open("antigravity_queued_send", new ReplayTransport(engineData("antigravity_queued_send")));
    await act(async () => void engine.play((e) => e.type === "queued"));
    await settle();
    expect(within(screen.getByRole("list", { name: "Queued messages" })).getByText(/Sent while the turn ran/)).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText("Reply"), "Another follow-up");
    expect(screen.getByRole("button", { name: "Queue" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Steer" })).not.toBeInTheDocument();
    await act(async () => void engine.play());
    await settle();
    expect(screen.getByRole("navigation", { name: "Projects" })).toBeInTheDocument();
  });

  it("shows why it could not start, when the engine could not", async () => {
    const refused = { kind: "unavailable", harness: "codex", message: "No such file or directory (os error 2)" };
    const client = createEngineClient({ invoke: () => Promise.reject(refused), listen: async () => () => {} });
    const store = new Store(client, testHost);
    render(<Root store={store} started={store.start().then(() => null, describeError)} />);
    await settle();
    const alert = screen.getByRole("alert");
    expect(within(alert).getByRole("heading", { name: "Chirality couldn't start" })).toBeInTheDocument();
    expect(alert).toHaveTextContent("Codex — No such file or directory (os error 2)");
  });
});
