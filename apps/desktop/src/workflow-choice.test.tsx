import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";

import { codexAccount, engineData, mount, ReplayTransport, settle } from "@chirality/engine-ui/testing";
import edition from "../library.json";
import { App } from "./App";

const project = {
  source: "Project",
  path: "/work/run/project/.chirality/workflows/estimate/WORKFLOW.md",
  marker: "List the parts, then cost each.",
};
const libraryRoot = `/example/${edition.tag}/workflows`;
const supplied = { source: edition.tag, path: `${libraryRoot}/estimate/WORKFLOW.md`, marker: "Start from the comparable job." };

function replayWithSyntheticLibrary(suppliedFirst: boolean, omitRecordedChoice = false) {
  const data = engineData("workflow_turn");
  const own = data.workflows.find((workflow) => workflow.source === "project" && workflow.name === "estimate");
  if (!own) throw new Error("Missing project method in workflow_turn");
  expect(own).toMatchObject({ name: "estimate", source: "project", path: project.path, id: project.path });
  const namesake = { ...own, source: libraryRoot, path: supplied.path, id: supplied.path, summary: "Compare similar work." };
  const featured = `${libraryRoot}/software-decomp/WORKFLOW.md`;
  data.workflows = suppliedFirst ? [namesake, own] : [own, namesake];
  data.workflows.push({ name: "software-decomp", path: featured, id: featured, source: libraryRoot, summary: "Divide the work." });
  data.instructions[supplied.path] = `# Estimate\n${supplied.marker}\n`;
  data.instructions[featured] = "# Divide the work";
  const initial = data.events.find((event) => event.type === "projects");
  if (!initial) throw new Error("Missing project list in workflow_turn");
  initial.projects.unshift({ id: "other-project", name: "Other", path: "/example/other" });
  if (omitRecordedChoice) {
    const history = data.reads.flatMap((read) => read.view.turns.flatMap((turn) => turn.items));
    const events = data.events.flatMap((event) => (event.type === "item" ? [event.item] : []));
    for (const { body } of [...history, ...events]) {
      if (body.kind === "userMessage") body.workflow = null;
    }
  }
  return new ReplayTransport(data, (s) => codexAccount(s, { state: "signedIn", email: "test@example.invalid", plan: null }));
}

beforeEach(() => localStorage.clear());

for (const suppliedFirst of [true, false]) {
  const first = suppliedFirst ? supplied : project;
  for (const choice of [project, supplied]) {
    it(`sends ${choice.source} estimate with ${first.source} first after the same project preview`, async ({ task }) => {
      const user = userEvent.setup();
      const transport = replayWithSyntheticLibrary(suppliedFirst);
      await mount(transport.client, <App />);
      await act(async () => void transport.play((e) => e.type === "projects"));
      await user.click(screen.getByRole("button", { name: "New thread in Other" }));
      await user.click(screen.getByRole("button", { name: "New thread in project" }));
      await user.click(await screen.findByRole("button", { name: /Workflow/ }));
      const menu = within(screen.getByRole("group", { name: "Workflow" }));
      const reader = (source: string) => menu.getByRole("button", { name: `Read estimate (${source})` });
      expect(menu.getByRole("button", { name: `Read software-decomp (${edition.tag})` })).toBeVisible();
      expect(reader(project.source)).toBeVisible();
      expect(menu.queryByRole("button", { name: `Read estimate (${supplied.source})` })).toBeNull();
      const initial = menu.getAllByRole("button", { name: /^Read / }).map((button) => button.getAttribute("aria-label")).sort();

      await user.type(menu.getByRole("searchbox"), "estimate");
      const reads = menu.getAllByRole("button", { name: /^Read estimate/ });
      expect(reads).toHaveLength(2);
      expect(reads[0]).toBe(reader(first.source));
      const attached = () => screen.queryByRole("button", { name: "Remove estimate" });
      const previews = [];
      for (const preview of [supplied, project]) {
        await user.click(reader(preview.source));
        const panel = within(screen.getByRole("complementary", { name: "Side panel" }));
        const marker = await panel.findByText(preview.marker);
        const source = panel.getByText(preview.source);
        expect(marker).toBeVisible();
        expect(panel.getByText(preview.path)).toBeVisible();
        expect(source).toBeVisible();
        expect(attached()).toBeNull();
        expect(transport.sent).toHaveLength(0);
        previews.push({ source: source.textContent, marker: marker.textContent, sends: transport.sent.length });
      }

      const options = menu.getAllByRole("button", { name: /^estimate/ });
      const option = options.find((button) => within(button).queryByText(choice.source));
      if (!option) throw new Error(`Missing option from ${choice.source}`);
      await user.click(option);
      expect(attached()).toBeVisible();
      await user.type(screen.getByRole("textbox"), "Try this method");
      expect(transport.sent).toHaveLength(0);
      await user.click(screen.getByRole("button", { name: "Send" }));
      await settle();
      expect(transport.sent).toHaveLength(1);
      const { command, args } = transport.sent[0]!;
      expect(command).toBe("start_thread");
      expect(args.project).toBe("project-1");
      expect(args.harness).toBe("codex");
      expect(args.message).toMatchObject({ workflow: choice.path, text: "Try this method" });
      if (!args.message || typeof args.message !== "object" || !("workflow" in args.message)) {
        throw new Error("Missing workflow in the outgoing message");
      }
      const { workflow } = args.message;
      Object.assign(task.meta, {
        observation: { first: first.source, chosen: choice.source, initial, previews, command, project: args.project, workflow },
      });
    });
  }
}

for (const gap of [false, true]) {
  const scenario = gap ? "leaves a missing choice unknown" : "recovers the project choice by path";
  it(scenario, async ({ task }) => {
    const transport = replayWithSyntheticLibrary(true, gap);
    const { store } = await mount(transport.client, <App panel="workflow" />);
    const start = await act(async () => transport.play((e) => e.type === "thread"));
    if (start?.type !== "thread") throw new Error("Missing recorded thread");
    await act(() => store.selectThread(start.thread.id));
    await act(async () => void transport.play());
    await settle();
    const panel = within(screen.getByRole("complementary", { name: "Side panel" }));
    const main = screen.getByRole("main");
    const conversation = within(main);
    expect(conversation.getByText("STUB[flow] Estimate this", { selector: "div" })).toBeVisible();
    expect(panel.getByRole("tab", { name: "Workflow", selected: true })).toBeVisible();
    const paths = panel.queryAllByText(/\/WORKFLOW\.md$/);
    const chips = main.querySelectorAll(".chip--workflow");
    if (gap) {
      expect(panel.getByText("No recorded workflow")).toBeVisible();
      expect(panel.queryByRole("heading")).toBeNull();
      expect(paths).toHaveLength(0);
      expect(chips).toHaveLength(0);
    } else {
      expect(paths).toHaveLength(1);
      expect(paths[0]).toBeVisible();
      expect(paths[0]?.textContent).toBe(project.path);
      expect(panel.getByText("Current file")).toBeVisible();
      expect(chips).toHaveLength(1);
      expect(chips[0]).toBeVisible();
      expect(chips[0]?.textContent?.trim()).toBe("estimate");
    }
    expect(transport.sent).toHaveLength(0);
    Object.assign(task.meta, { observation: { history: gap ? "omitted" : "recorded", workflow: paths[0]?.textContent ?? null } });
  });
}
