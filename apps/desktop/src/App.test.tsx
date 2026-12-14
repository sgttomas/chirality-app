// The Chirality App over what the real engine emitted from recorded Codex sessions.
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { createEngineClient } from "@chirality/engine-ui";
import { engineData, mount, ReplayTransport, settle, testHost } from "@chirality/engine-ui/testing";
import { render } from "@testing-library/react";

import { App, AgentView } from "./App";
import { AgentSession } from "./agent";

const signedIn = (name: string) => new ReplayTransport(engineData(name), (s) => ({ ...s, account: { state: "signedIn", email: "person@example.com", plan: null } }));

/** Mounts the app over a recording and follows its first thread from its start. */
async function open(name: string) {
  const engine = signedIn(name);
  const mounted = await mount(engine.client, <App />);
  const first = await act(async () => engine.play((e) => e.type === "thread"));
  if (first?.type !== "thread") throw new Error("no thread");
  await act(() => mounted.store.selectThread(first.thread.id));
  await settle();
  return { engine, ...mounted };
}

beforeEach(() => localStorage.clear());

// Synthetic Library listings over the recorded picker. Project methods keep their own names.
for (const tag of ["library-v3.8.0", "library-v4.0.0"]) {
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
  it("starts with first use while signed out", async () => {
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

  it("shows why it could not start, when the engine could not", async () => {
    const refused = { kind: "codexUnavailable", message: "No such file or directory (os error 2)" };
    const client = createEngineClient({ invoke: () => Promise.reject(refused), listen: async () => () => {} });
    const session = new AgentSession(async () => ({ engine: client, host: testHost }));
    render(<AgentView session={session} visible />);
    await settle();
    const alert = screen.getByRole("alert");
    expect(within(alert).getByRole("heading", { name: "Agent couldn't start" })).toBeInTheDocument();
    expect(alert).toHaveTextContent("Codex isn't running: No such file or directory (os error 2)");
  });
});
