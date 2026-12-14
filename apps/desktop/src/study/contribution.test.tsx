import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { codexAccount, engineData, ReplayTransport, testHost } from "@chirality/engine-ui/testing";
import { AgentSession } from "../agent";
import { Study } from "./Study";
import { passageText, passages, selected } from "./passages";
import example from "../../../../docs/examples/maintenance-access/case.json";

const text = (name: string) => screen.getByRole("textbox", { name }) as HTMLTextAreaElement;
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const write = (name: string, value: string) => fireEvent.change(text(name), { target: { value } });
const select = (name: string, value: string) => fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } });
const filter = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Filter passages" }), { target: { value } });
const copyLabel = "Copy and paste into the chosen thread";
const pending = () => screen.getByLabelText("Original selection");
const cannotCopy = () => {
  expect(screen.queryByRole("textbox", { name: copyLabel })).toBeNull();
  expect(screen.queryByRole("button", { name: "Allow this copy" })).toBeNull();
};

const common = ["East and west · unit A needs 2.4 m", "East and west · unit B needs 3.0 m"];
const east = "East · alternate in June only";
const west = "West · allow simultaneous work";
const unshared = "Private estimate";
const source = [...common, east, west, unshared].join("\n");
const relation = "Share if access can alternate";

afterEach(() => vi.restoreAllMocks());

function open(selectThread = true) {
  // Duplicate the recorded title in a different project and simulate later removal.
  const data = engineData("text_turn");
  const original = data.after.threads[0]!;
  const second = { id: "north", name: "North", path: "/sample/north" };
  const other = { ...original, project: second.id, id: "north-thread" };
  const replay = new ReplayTransport(data, () => ({
    ...codexAccount(data.after, { state: "signedIn", email: null, plan: null }),
    projects: [...data.after.projects, second], threads: [original, other],
  }));
  replay.play();
  data.reads.push({ afterEvents: data.events.length, view: { ...data.reads[0]!.view, summary: other } });
  data.events.push({ type: "threadRemoved", thread: other.id });
  const connect = vi.fn(async () => ({ engine: replay.client, host: testHost, thread: selectThread ? original.id : undefined }));
  const session = new AgentSession(connect);
  const view = render(<Study session={session} />);
  write("Account A", source);
  write("Account B", "Other account");
  write("Relationship", relation);
  return { session, replay, connect, original, other, ...view };
}

async function invite() {
  const u = userEvent.setup({ delay: null });
  await u.click(button("Agent"));
  expect(await screen.findByRole("navigation", { name: "Projects" })).toBeVisible();
  await u.click(button("Scratchpad"));
}

function pick() {
  click("Prepare for Agent");
  filter("East");
  click("Select visible");
}

it("permits inspection with no chosen conversation or store and preserves the indicated subset", () => {
  const { session, connect } = open();
  expect(button("Prepare for Agent")).toHaveAttribute("aria-expanded", "false");
  click("Prepare for Agent");
  expect(button("Prepare for Agent")).toHaveAttribute("aria-expanded", "true");
  expect(text("Note to include")).toHaveAttribute("spellcheck", "false");
  expect(button("Leave open")).toBeDisabled();
  const wanted = screen.getByRole("checkbox", { name: /A3/ });
  fireEvent.click(wanted);
  expect(wanted).toBeChecked();
  fireEvent.click(wanted);
  expect(button("Leave open")).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /Relationship 1/ }));
  click("Leave open");
  expect(pending().textContent).toBe("Relationship 1  " + relation);
  expect(screen.getByText("No conversation chosen")).toBeVisible();
  cannotCopy();
  click("Clear");
  filter("missing");
  expect(screen.getByText("No passages")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Choose a passage");
  fireEvent.click(screen.getByLabelText("Follow changes to the selection"));
  expect(screen.getByLabelText("New candidate")).toHaveTextContent("No passages");
  click("Discard review");
  click("Prepare for Agent");
  expect(session.current()).toBeNull();
  expect(connect).not.toHaveBeenCalled();
});

it("requires a fresh indication before review when lines move or a filter exposes new text", () => {
  open();
  click("Prepare for Agent");
  fireEvent.click(screen.getByRole("checkbox", { name: /A3/ }));
  write("Account A", "Confidential note\n" + source);
  expect(screen.getByRole("checkbox", { name: /A3/ })).not.toBeChecked();
  expect(button("Leave open")).toBeDisabled();
  filter("East");
  click("Select visible");
  write("Account A", source + "\nEast private margin");
  expect(button("Leave open")).toBeDisabled();
  click("Select visible");
  filter("west");
  expect(button("Leave open")).toBeDisabled();
});

it("keeps a note distinct from a lost selection and leaves private fields out of spelling services", async () => {
  const { replay } = open();
  await invite();
  pick();
  expect(text("Record to keep separately")).toHaveAttribute("spellcheck", "false");
  expect(screen.getByRole("searchbox", { name: "Filter passages" })).toHaveAttribute("spellcheck", "false");
  write("Note to include", "Confirm this one clearance.");
  click("Review for this thread");
  fireEvent.click(screen.getByLabelText("Follow changes to the selection"));
  filter("no matching passage");
  expect(screen.getByLabelText("New candidate").textContent).toBe("No passages");
  expect(pending()).toHaveTextContent("Confirm this one clearance.");
  expect(button("Review for this thread")).toBeDisabled();
  cannotCopy();
  expect(replay.sent).toEqual([]);
});

for (const follow of [false, true]) {
  it("keeps A, B and C addressed while A, B and D become visible with following " + follow, async () => {
    const { replay, original } = open();
    await invite();
    pick();
    click("Review for this thread");
    const originalSelection = pending().textContent;
    expect(originalSelection).toBe(["A1  " + common[0], "A2  " + common[1], "A3  " + east].join("\n"));
    if (follow) fireEvent.click(screen.getByLabelText("Follow changes to the selection"));
    click("Allow this copy");
    expect(text(copyLabel).value).toContain(east);
    filter("west");
    expect(screen.getByRole("status")).toHaveTextContent("selection or source changed");
    expect(pending().textContent).toEqual(originalSelection);
    expect(screen.getAllByText(original.project + " / " + original.id)).toHaveLength(2);
    if (follow) expect(screen.getByLabelText("New candidate").textContent)
      .toEqual(["A1  " + common[0], "A2  " + common[1], "A4  " + west].join("\n"));
    else expect(screen.queryByLabelText("New candidate")).toBeNull();
    cannotCopy();
    filter("East");
    cannotCopy();
    expect(replay.sent).toEqual([]);
  });
}

it("switching project, returning and then losing a destination never redirects a copy", async () => {
  const { session, replay, original, other } = open(false);
  await invite();
  pick();
  expect(screen.queryByRole("button", { name: "Review for this thread" })).toBeNull();
  const state = session.state();
  if (state.phase !== "ready") throw Error("Expected an active session");
  await act(() => state.store.selectThread(original.id));
  click("Review for this thread");
  click("Allow this copy");
  await act(() => state.store.selectThread(other.id));
  expect(screen.getByText(original.project + " / " + original.id)).toBeVisible();
  expect(screen.getByText(other.project + " / " + other.id)).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Choose a conversation");
  cannotCopy();
  await act(() => state.store.selectThread(original.id));
  cannotCopy();
  await act(() => state.store.selectThread(other.id));
  click("Review for this thread");
  expect(screen.queryByLabelText(copyLabel)).toBeNull();
  click("Allow this copy");
  expect(text(copyLabel)).toBeVisible();
  await act(async () => void replay.play());
  expect(session.current()).toEqual({ project: other.project, thread: null });
  cannotCopy();
  expect(screen.getByText(other.project + " / " + other.id)).toBeVisible();
  expect(replay.sent).toEqual([]);
});

for (const [purpose, lead] of [
  ["advice", "Please advise"], ["suggestion", "Consider this suggestion"], ["edit", "Please revise only this copy"],
]) {
  for (const inferred of [false, true]) {
    it("requires a separate decision for " + purpose + " with inferred origin " + inferred, async () => {
      const { replay } = open();
      await invite();
      pick();
      select("Purpose", purpose);
      if (inferred) fireEvent.click(screen.getByLabelText("An agent suggested these passages"));
      click("Review for this thread");
      expect(screen.getByText(inferred ? "Suggested by agent" : "Selected by you")).toBeVisible();
      expect(screen.getByText(/no access to live data/)).toBeVisible();
      expect(screen.queryByLabelText(copyLabel)).toBeNull();
      click("Allow this copy");
      const transfer = text(copyLabel);
      expect(transfer.value.startsWith(lead)).toBe(true);
      expect(transfer.value).toContain("saved copy");
      expect(transfer.value).not.toContain(unshared);
      expect(transfer.value).not.toContain(west);
      expect(transfer.value).not.toContain("Other account");
      expect(transfer.value).not.toContain(relation);
      select("Purpose", purpose === "advice" ? "edit" : "advice");
      expect(screen.getByRole("status")).toHaveTextContent("request changed");
      cannotCopy();
      expect(replay.sent).toEqual([]);
    });
  }
}

it("requires a new choice after revocation before the copy is transferred", async () => {
  const { replay } = open();
  await invite();
  pick();
  click("Review for this thread");
  click("Allow this copy");
  click("Withdraw permission");
  cannotCopy();
  expect(screen.getByRole("status")).toHaveTextContent("withdrawn");
  click("Review for this thread");
  expect(screen.queryByLabelText(copyLabel)).toBeNull();
  expect(replay.sent).toEqual([]);
});

it("records a prior transfer without reviving its authority or dropping an inferred origin", async () => {
  const { replay } = open();
  await invite();
  pick();
  fireEvent.click(screen.getByLabelText("An agent suggested these passages"));
  click("Review for this thread");
  click("Allow this copy");
  const earlier = text(copyLabel).value;
  click("Withdraw permission");
  filter("west");
  cannotCopy();
  click("I already shared the earlier copy");
  expect(screen.getByLabelText("Shared passages").textContent).toBe(earlier);
  expect(screen.getByText("Suggested by agent")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("Permission withdrawn");
  expect(replay.sent).toHaveLength(0);
});

it("manually carries only the chosen operating term into the recorded thread, then declines after a new edit", async () => {
  const { session, replay, original } = open();
  const u = userEvent.setup({ delay: null });
  const term = example.evidence[1].record;
  write("Account A", term + "\n" + unshared);
  click("Try a variation");
  write("Alternative relationship", "Only for this outage");
  await invite();
  click("Prepare for Agent");
  fireEvent.click(screen.getByRole("checkbox", { name: /A1/ }));
  const prompt = "How does this constrain our assumption?";
  write("Note to include", prompt);
  write("Record to keep separately", "Basis D-18");
  click("Review for this thread");
  click("Allow this copy");
  const manual = text(copyLabel);
  fireEvent.focus(manual);
  const copied = manual.value;
  expect(manual.selectionEnd - manual.selectionStart).toEqual(copied.length);
  expect(copied.endsWith("A1  " + term + "\n" + prompt)).toBe(true);
  expect(replay.sent).toEqual([]);
  await u.click(button("Agent"));
  const main = within(screen.getByRole("main"));
  const composer = main.getByRole("textbox");
  expect(composer).toHaveValue("");
  fireEvent.change(composer, { target: { value: copied } });
  await u.click(main.getByRole("button", { name: "Send" }));
  expect(replay.sent).toMatchObject([{ command: "send", args: { thread: original.id, message: { text: copied } } }]);
  for (const privateText of [unshared, "Basis D-18", relation, "Only for this outage", "Other account"]) {
    expect(JSON.stringify(replay.sent)).not.toContain(privateText);
  }
  // Replay a labelled variation of a recorded reply as a later turn.
  const prior = replay.data.events.find(e => e.type === "item" && e.item.body.kind === "agentMessage" && e.item.done);
  if (prior?.type !== "item") throw Error("No recorded agent message");
  const answer = "Only one outage was covered.";
  replay.data.events.splice(-1, 0,
    { type: "turnStarted", thread: original.id, turn: "example-reply" },
    { type: "item", thread: original.id, turn: "example-reply",
      item: { ...prior.item, id: "example-answer", body: { kind: "agentMessage", text: answer } } },
  );
  await act(async () => void replay.play(e => e.type === "item"));
  const recorded = (await main.findByText(answer)).textContent!;
  await u.click(button("Scratchpad"));
  click("I shared this copy");
  expect(screen.getByLabelText("Shared passages").textContent).toBe(copied);
  expect(text("Reply")).toHaveAttribute("spellcheck", "false");
  expect(screen.getByText("Record to keep separately · Basis D-18")).toBeVisible();
  write("Account B", "Intervening edit");
  write("Reply", recorded);
  click("Decline reply");
  expect(screen.getByText("Reply declined")).toBeVisible();
  expect(text("Account B")).toHaveValue("Intervening edit");
  expect(text("Alternative relationship")).toHaveValue("Only for this outage");
  expect(session.current()).toEqual({ project: original.project, thread: original.id });
  expect(replay.sent).toHaveLength(1);
});

it("keeps a lost response unknown, keeps a reply separately and does not let a new participant inherit access", async () => {
  const { session, replay, other, unmount } = open();
  const before = JSON.stringify([localStorage, sessionStorage]);
  await invite();
  pick();
  write("Record to keep separately", "Review log 4");
  click("Review for this thread");
  click("Allow this copy");
  click("I shared this copy");
  expect(screen.getByRole("combobox", { name: "Reported outcome" })).toHaveValue("unknown");
  click("Withdraw permission");
  expect(screen.getByRole("status")).toHaveTextContent("earlier copy remains");
  click("Contributions");
  click("Contributions");
  expect(screen.getByRole("combobox", { name: "Reported outcome" })).toHaveValue("unknown");
  select("Reported outcome", "refused");
  expect(screen.getByRole("combobox", { name: "Reported outcome" })).toHaveValue("refused");
  select("Reported outcome", "applied");
  expect(screen.getByRole("combobox", { name: "Reported outcome" })).toHaveValue("applied");
  write("Account B", "Newer material");
  write("Reply", "Check the north hall");
  click("Keep reply separately");
  expect(screen.getByLabelText("Kept reply")).toHaveTextContent("Check the north hall");
  expect(text("Account B")).toHaveValue("Newer material");
  const state = session.state();
  if (state.phase !== "ready") throw Error("No session");
  await act(() => state.store.selectThread(other.id));
  click("New selection");
  expect(button("Review for this thread")).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /A1/ }));
  click("Review for this thread");
  expect(screen.queryByLabelText(copyLabel)).toBeNull();
  expect(pending()).toHaveTextContent(common[0]);
  expect(pending()).not.toHaveTextContent(east);
  expect(screen.getByText("Record to keep separately · Review log 4")).toBeVisible();
  expect(text("Record to keep separately")).toHaveValue("");
  expect(replay.sent).toEqual([]);
  unmount();
  const next = new AgentSession(vi.fn());
  render(<Study session={next} />);
  click("Prepare for Agent");
  expect(screen.queryByLabelText("Shared passages")).toBeNull();
  expect(text("Account A")).toHaveValue("");
  expect(JSON.stringify([localStorage, sessionStorage])).toBe(before);
});

it("offers only the working variation and pauses if its terms change", async () => {
  const { replay } = open();
  click("Try a variation");
  write("Alternative relationship", "Only during a planned shutdown");
  await invite();
  click("Prepare for Agent");
  fireEvent.click(screen.getByRole("checkbox", { name: /Variation 1/ }));
  click("Review for this thread");
  expect(pending().textContent).toBe("Variation 1  Only during a planned shutdown");
  click("Allow this copy");
  expect(text(copyLabel).value).not.toContain(relation);
  expect(text(copyLabel).value).not.toContain(unshared);
  write("Alternative relationship", "Only in June");
  cannotCopy();
  expect(pending()).not.toHaveTextContent("Only in June");
  expect(screen.getByRole("status")).toHaveTextContent("changed");
  click("Discard");
  expect(screen.getByRole("status")).toHaveTextContent("Choose a passage");
  expect(replay.sent).toEqual([]);
});

it("keeps empty lines out without changing original line references", () => {
  const account = { kind: "item", id: "A", text: "one\n\nthree" } as const;
  const pair = { kind: "pair", id: "pair", left: account, right: { ...account, id: "B", text: "" }, relationship: null } as const;
  const rows = passages(pair, null);
  expect(rows.map(r => r.id)).toEqual(["A1", "A3"]);
  expect(selected(rows, 1, "", "").subject.id).toBe("A1,A3");
  expect(() => passageText(pair)).toThrow(/selection/);
});

for (const next of ["Review for this thread", "Discard review"]) {
  it("preserves a sent copy with its original recipient when leaving by " + next, async () => {
    const { session, replay, original, other } = open();
    await invite();
    pick();
    write("Record to keep separately", "Disclosure log 6");
    fireEvent.click(screen.getByLabelText("An agent suggested these passages"));
    click("Review for this thread");
    expect(screen.getByLabelText("An agent suggested these passages")).toBeDisabled();
    click("Allow this copy");
    const sent = text(copyLabel).value;
    click("Agent");
    const composer = within(screen.getByRole("main")).getByRole("textbox");
    fireEvent.change(composer, { target: { value: sent } });
    await userEvent.setup({ delay: null }).click(button("Send"));
    expect(replay.sent).toMatchObject([{ command: "send", args: { thread: original.id, message: { text: sent } } }]);
    expect(sent).not.toContain("Disclosure log 6");
    const state = session.state();
    if (state.phase !== "ready") throw Error("Expected a session");
    await act(() => state.store.selectThread(other.id));
    click("Scratchpad");
    click(next);
    const earlier = within(screen.getByRole("region", { name: "Earlier copy" }));
    expect(earlier.getByText("Sharing unconfirmed")).toBeVisible();
    expect(earlier.getByText("Suggested by agent")).toBeVisible();
    expect(earlier.getByText(original.project + " / " + original.id)).toBeVisible();
    expect(earlier.getByLabelText("Earlier passages").textContent).toBe(sent);
    expect(earlier.getByText("Record to keep separately · Disclosure log 6")).toBeVisible();
    expect(text("Record to keep separately")).toHaveValue("");
    expect(screen.queryByLabelText(copyLabel)).toBeNull();
    if (next === "Discard review") click("Review for this thread");
    click("Allow this copy");
    expect(screen.getByText(other.project + " / " + other.id)).toBeVisible();
    click("I shared this copy");
    const later = within(screen.getByRole("region", { name: "Shared copy" }));
    expect(later.getByText(other.project + " / " + other.id)).toBeVisible();
    expect(later.queryByText(/Disclosure log/)).toBeNull();
    fireEvent.click(earlier.getByRole("button", { name: "I shared the earlier copy" }));
    expect(screen.getAllByRole("region", { name: "Shared copy" })).toHaveLength(2);
    expect(earlier.getByText("Shared by you")).toBeVisible();
    expect(earlier.getByLabelText("Shared passages").textContent).toBe(sent);
    expect(earlier.getByText(original.project + " / " + original.id)).toBeVisible();
    expect(earlier.getByText("Record to keep separately · Disclosure log 6")).toBeVisible();
    expect(session.current()).toEqual({ project: other.project, thread: other.id });
    expect(replay.sent).toHaveLength(1);
  });
}

it("keeps a record note with an open review until the first destination is chosen", async () => {
  const { replay, original } = open();
  pick();
  write("Record to keep separately", "Pending basis");
  click("Leave open");
  cannotCopy();
  await invite();
  click("Review for this thread");
  expect(text("Record to keep separately")).toHaveValue("Pending basis");
  expect(screen.queryByRole("region", { name: "Earlier copy" })).toBeNull();
  click("Allow this copy");
  expect(text(copyLabel).value).not.toContain("Pending basis");
  click("I shared this copy");
  const shared = within(screen.getByRole("region", { name: "Shared copy" }));
  expect(shared.getByText("Record to keep separately · Pending basis")).toBeVisible();
  expect(shared.getByText(original.project + " / " + original.id)).toBeVisible();
  expect(replay.sent).toEqual([]);
});

it("does not infer a disclosure from permission, including after withdrawal", async () => {
  const { replay } = open();
  await invite();
  pick();
  click("Review for this thread");
  click("Discard review");
  expect(screen.queryByRole("region", { name: "Earlier copy" })).toBeNull();
  click("Review for this thread");
  click("Allow this copy");
  click("Withdraw permission");
  click("Discard review");
  const earlier = within(screen.getByRole("region", { name: "Earlier copy" }));
  expect(earlier.getByText("Sharing unconfirmed")).toBeVisible();
  expect(earlier.getByText("Permission withdrawn")).toBeVisible();
  expect(earlier.queryByRole("combobox")).toBeNull();
  fireEvent.click(earlier.getByRole("button", { name: "I did not share it" }));
  expect(earlier.getByText("Not shared")).toBeVisible();
  expect(earlier.queryByRole("button", { name: "Withdraw permission" })).toBeNull();
  expect(screen.queryByLabelText("Shared passages")).toBeNull();
  expect(replay.sent).toEqual([]);
});
