import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { engineData, ReplayTransport, testHost } from "@chirality/engine-ui/testing";

import page from "../../index.html?raw";
import { AgentSession } from "../agent";
import { connect } from "../connect";

vi.mock("../connect", () => ({ connect: vi.fn() }));

it("starts on a fresh profile, keeps both accounts through simulated sign-in and cancellation, then edits again", async () => {
  const data = engineData("text_turn");
  const codex = data.before.harnesses.find(h => h.harness === "codex")!;
  data.events.unshift(
    { type: "harness", state: { ...codex, account: { state: "signingIn", url: "https://example.invalid/sign-in" } } },
    { type: "harness", state: codex },
  );
  const replay = new ReplayTransport(data);
  const requests = vi.spyOn(replay, "invoke");
  const openUrl = vi.fn();
  vi.mocked(connect).mockResolvedValue({ engine: replay.client, host: { ...testHost, openUrl } });
  const open = vi.spyOn(AgentSession.prototype, "open");
  const write = vi.spyOn(Storage.prototype, "setItem");
  const html = new DOMParser().parseFromString(page, "text/html");
  document.body.replaceChildren(...html.body.children);
  await act(async () => { await import("./main"); });

  const u = userEvent.setup({ delay: null });
  const a = screen.getByRole("textbox", { name: "Account A" });
  const b = screen.getByRole("textbox", { name: "Account B" });
  expect(a).toBeVisible();
  expect(a).toBeEnabled();
  expect(b).toBeVisible();
  expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
  await u.type(a, "An early train");
  await u.type(b, "The clock was slow");
  await u.click(screen.getByRole("button", { name: "Reverse order" }));
  expect(screen.getAllByRole("textbox").slice(0, 2)).toEqual([b, a]);
  expect(open).not.toHaveBeenCalled();
  expect(connect).not.toHaveBeenCalled();
  expect(requests).not.toHaveBeenCalled();

  await u.click(screen.getByRole("button", { name: "Agent" }));
  await u.click(screen.getByRole("button", { name: "Sign in" }));
  await act(async () => void replay.play(event => event.type === "harness"));
  await u.click(screen.getByRole("button", { name: "Scratchpad" }));
  expect(a).toBeVisible();
  fireEvent.change(a, { target: { value: "A late train" } });
  await u.click(screen.getByRole("button", { name: "Agent" }));
  await u.click(screen.getByRole("button", { name: "Cancel" }));
  await act(async () => void replay.play(event => event.type === "harness"));
  await u.click(screen.getByRole("button", { name: "Scratchpad" }));
  expect(screen.getAllByRole("textbox").slice(0, 2)).toEqual([b, a]);
  expect(a).toHaveValue("A late train");
  await u.type(b, " by ten minutes");
  expect(b).toHaveValue("The clock was slow by ten minutes");
  expect(open).toHaveBeenCalledTimes(1);
  expect(connect).toHaveBeenCalledTimes(1);
  expect(requests.mock.calls.map(([name]) => name)).toEqual(["snapshot", "sign_in", "cancel_sign_in"]);
  expect(replay.sent).toHaveLength(0);
  expect(openUrl).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});
