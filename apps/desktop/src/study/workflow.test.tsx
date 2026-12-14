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
