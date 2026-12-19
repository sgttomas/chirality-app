// The Chirality App over what the real engine emitted from recorded Codex,
// Claude Code and Antigravity sessions.
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createEngineClient } from "@chirality/engine-ui";
import { codexAccount, engineData, mount, ReplayTransport, settle, testHost } from "@chirality/engine-ui/testing";

import { App, AgentView } from "./App";
import { AgentSession } from "./agent";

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

// Synthetic Library listings over the recorded picker. Project methods keep their own names.
for (const tag of ["library-v3.8.0", "library-v4.0.0", "library-v4.0.1", "library-v4.1.0"]) {
  it("features the supplied methods available in " + tag + " and keeps project review separate", async () => {
    const common = [
      "create-workflow", "prepare-sources-and-dbm", "project-decomp", "project-setup", "reconciliation",
      "reverse-engineer-software", "scope-change", "software-decomp", "software-prd", "audit-scope-closure",
      "bounded-reconciliation", "define-work", "dependency-extract", "scope-of-work",
    ];
    const featured = tag === "library-v3.8.0" ? [...common, "project-setup-retained", "review"] : common;
    const engine = signedIn("workflow_turn");
    const source = "/supplied/" + tag + "/workflows";
    const project = "/work/run/project/.chirality/workflows/review/WORKFLOW.md";
    engine.data.workflows = [...featured, "unfeatured-example"].map(name => {
      const path = source + "/" + name + "/WORKFLOW.md";
      return { name, id: path, path, source, summary: "Supplied" };
    });
    engine.data.workflows.push({ name: "review", path: project, id: project, source: "project", summary: "Local" });
    engine.data.instructions[project] = "# My review";
    const user = userEvent.setup({ delay: null });
    await mount(engine.client, <App />);
    await act(async () => void engine.play(e => e.type === "projects"));
    await user.click(screen.getByRole("button", { name: "New thread in project" }));
    await user.click(await screen.findByRole("button", { name: /Workflow/ }));
    const picker = within(screen.getByRole("group", { name: "Workflow" }));
    const reads = () => picker.getAllByRole("button", { name: /^Read / }).map(b => b.getAttribute("aria-label"));
    expect(reads()).toEqual([...featured.map(name => `Read ${name} (${tag})`), "Read review (Project)"]);
    await user.type(picker.getByRole("searchbox"), "review");
    expect(reads()).toEqual(tag === "library-v3.8.0"
      ? ["Read review (library-v3.8.0)", "Read review (Project)"] : ["Read review (Project)"]);
    await user.click(picker.getByRole("button", { name: "Read review (Project)" }));
    expect(await screen.findByText(project)).toBeVisible();
    expect(await screen.findByText("My review")).toBeVisible();
    expect(engine.sent).toHaveLength(0);
  });
}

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

  describe.each([
    ["claudeCode", "Claude Code"],
    ["antigravity", "Antigravity"],
  ] as const)("%s without Codex", (harness, name) => {
    const list = () => within(screen.getByRole("list", { name: "Harnesses" }));
    const click = (name: string) => userEvent.click(list().getByRole("button", { name }));

    it("offers sign-in after installation and allows cancellation and retry on first use", async () => {
      const engine = new ReplayTransport(engineData(`${harness}_lifecycle`));
      const invoke = vi.spyOn(engine, "invoke");
      await mount(engine.client, <App />);
      await click(`Install ${name}`);
      expect(invoke).toHaveBeenCalledWith("install_harness", { harness });
      const ready = await act(async () => engine.play((e) => e.type === "harness" && e.state.install.state === "ready"));
      if (ready?.type !== "harness") throw new Error("Missing completed installation");
      expect(engine.calls).not.toContain("sign_in");
      await click(`Sign in to ${name}`);
      expect(invoke).toHaveBeenCalledWith("sign_in", { harness });
      await act(async () => void engine.play((e) => e.type === "harness" && e.state.account.state === "browserSignIn"));
      expect(screen.getByRole("status")).toHaveTextContent(/browser/i);
      await click(`Cancel ${name} sign-in`);
      expect(invoke).toHaveBeenCalledWith("cancel_sign_in", { harness });
      // The recording follows success. Replay the pre-login state to model cancellation.
      act(() => engine.emit(ready));
      await click(`Sign in to ${name}`);
      expect(engine.calls.filter((call) => call === "sign_in")).toHaveLength(2);
      expect(screen.getByRole("button", { name: "Install Codex" })).toBeEnabled();
    });

    it("can sign in again from Harnesses after reopening a project", async () => {
      const engine = new ReplayTransport({ ...engineData(`${harness}_restart`), options: engineData(harness).options });
      const invoke = vi.spyOn(engine, "invoke");
      await mount(engine.client, <App />);
      await userEvent.click(screen.getByRole("button", { name: /^Harnesses/ }));
      await click(`Sign in to ${name}`);
      await act(async () => void engine.play((e) => e.type === "harness" && e.state.account.state === "browserSignIn"));
      expect(list().getByRole("button", { name: `Cancel ${name} sign-in` })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
      await act(async () => void engine.play((e) => e.type === "harness" && e.state.account.state === "signedIn"));
      await settle();
      expect(screen.queryByRole("button", { name: /sign out/i })).toBeNull();
      await click(`Sign in again to ${name}`);
      expect(invoke).toHaveBeenCalledWith("sign_in", { harness });
      expect(engine.calls.filter((call) => call === "sign_in")).toHaveLength(2);
      expect(engine.sent).toEqual([]);
    });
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

  it.each([
    ["claudeCode", "Claude Code"],
    ["antigravity", "Antigravity"],
  ] as const)("sends the chosen %s model and reopens the same thread with Codex available", async (harness, label) => {
    const data = engineData(harness);
    // Combine two recorded installations and start with the other harness selected.
    const codex = engineData("text_turn").before.harnesses.find(h => h.harness === "codex")!;
    const replay = new ReplayTransport(data, s => ({
      ...s, harnesses: s.harnesses.map(h => h.harness === "codex" ? codex : h),
    }));
    const project = data.before.projects[0]!.id;
    const user = userEvent.setup({ delay: null });
    const session = new AgentSession(async () => ({ engine: replay.client, host: testHost, project }));
    const ui = render(<AgentView session={session} visible />);
    const picker = await screen.findByTitle("Harness");
    await user.click(picker);
    await user.click(screen.getByRole("option", { name: "Codex" }));
    // Switching harnesses remounts the composer.
    expect(screen.getByTitle("Harness")).toHaveTextContent("Codex");
    await user.click(screen.getByTitle("Harness"));
    await user.click(screen.getByRole("option", { name: label }));
    const options = data.configuredOptions!;
    const model = data.options!.find(o => o.id === "model")!;
    const id = options.find(o => o.id === model.id)!.current;
    const choice = model.choices.find(c => c.id === id)!;
    await user.click(await screen.findByTitle(model.label));
    await user.click(screen.getByRole("option", { name: choice.label }));
    expect(replay.optionReads.at(-1)).toMatchObject({ project, harness, thread: null, settings: { values: { model: id } } });
    await user.type(screen.getByRole("textbox"), "Compare the two layouts");
    expect(replay.sent).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await settle();
    const values = Object.fromEntries(options.map(o => [o.id, o.current]));
    expect(replay.sent).toMatchObject([{ command: "start_thread", args: {
      project, harness, message: { text: "Compare the two layouts" }, settings: { access: "unknown", values },
    } }]);
    const thread = data.after.threads[0]!.id;
    expect(session.current()).toEqual({ project, thread });
    ui.unmount();
    const restored = new ReplayTransport(data, () => data.after);
    restored.play();
    const reopened = new AgentSession(async () => ({ engine: restored.client, host: testHost, thread }));
    render(<AgentView session={reopened} visible />);
    await settle();
    expect(reopened.current()).toEqual({ project, thread });
    expect(restored.optionReads.at(-1)).toMatchObject({ project, harness, thread });
    expect(screen.getByTitle(model.label)).toHaveTextContent(choice.label);
    expect(screen.queryByTitle("Harness")).toBeNull();
    expect(restored.sent).toEqual([]);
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
    const session = new AgentSession(async () => ({ engine: client, host: testHost }));
    render(<AgentView session={session} visible />);
    await settle();
    const alert = screen.getByRole("alert");
    expect(within(alert).getByRole("heading", { name: "Agent couldn't start" })).toBeInTheDocument();
    expect(alert).toHaveTextContent("Codex — No such file or directory (os error 2)");
  });
});
