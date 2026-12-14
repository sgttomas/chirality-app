import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import example from "../../../../docs/examples/maintenance-access/case.json";
import { AgentSession } from "../agent";
import { Study } from "./Study";

const text = (name: string) => screen.getByRole("textbox", { name }) as HTMLTextAreaElement;
const change = (name: string, value: string) => fireEvent.change(text(name), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const independent = "Both crews can work at once. Keep separate strips.";
const staggered = "Only one crew at a time. Share the wider strip.";

function passage(unit: typeof example.accounts[number]) {
  return unit.ref + "  ·  " + unit.name + "  |  " + unit.width + " m wide, " + unit.length + " m long. "
    + unit.note + " Clear strip: " + unit.access + " m.";
}

// An ordinary width calculation outside the App. Its input is the rule the person is trying.
function layout(rule: string, rack: number) {
  if (rule !== independent && rule !== staggered) return null;
  const [a, b] = example.accounts;
  const strip = rule === independent ? a.access + b.access : Math.max(a.access, b.access);
  const width = a.width + b.width + strip;
  const [east, north] = example.layouts;
  return {
    width, area: +(a.length * (strip - example.decision.access)).toFixed(2),
    east: +(east.available - width - east.fixed).toFixed(2),
    north: +(north.available - width - rack).toFixed(2),
  };
}

it("tries, reopens, withdraws and restores one access rule with both original accounts intact", () => {
  const connect = vi.fn();
  render(<Study session={new AgentSession(connect)} />);
  const [a, b] = example.accounts.map(passage);
  const basis = [a, b];
  const originals = () => [text("Account A").value, text("Account B").value];
  const fixed = example.layouts[1].fixed;
  const check = () => layout(text("Relationship").value, fixed);
  const separate = { width: 16.4, area: 21.6, east: -2.4, north: 1 };
  const shared = { width: 14, area: 0, east: 0, north: 3.4 };
  change("Account A", a);
  change("Account B", b);
  change("Relationship", independent);
  expect(check()).toEqual(separate);
  click("Try a variation");
  change("Alternative relationship", staggered);
  expect(layout(text("Alternative relationship").value, fixed)).toEqual(shared);
  expect(originals()).toEqual(basis);
  expect(check()).toEqual(separate);
  click("Keep a copy");
  const kept = within(screen.getByRole("region", { name: "Kept copy" }));
  expect(kept.getAllByRole("blockquote").map(node => node.querySelector("p")?.textContent)).toEqual(basis);
  const copied = text("Relationship in kept copy").value;
  expect(layout(copied, fixed)).toEqual(shared);
  change("Relationship", copied);
  expect(check()).toEqual(shared);
  click("Withdraw relationship");
  expect(check()).toBeNull();
  expect(originals()).toEqual(basis);
  change("Relationship", independent);
  expect(check()).toEqual(separate);
  expect(layout(text("Relationship").value, 3)).toEqual({ ...separate, north: -0.8 });
  expect(check()).toEqual(separate);
  expect(originals()).toEqual(basis);
  expect(connect).not.toHaveBeenCalled();
});

it("holds the drawing fixed and distinguishes three earlier records from the current requirement", () => {
  const [standing, once, missing] = example.evidence;
  expect(standing).toMatchObject({ date: "22 Mar 2018", record: expect.stringContaining("until") });
  expect(once).toMatchObject({ date: "22 Mar 2018", record: expect.stringContaining("June 2018 outage only") });
  expect(missing.record).toContain("no copy");
  expect(example.decision.record).toContain("life of the plant");
  expect(example.current.record).toContain("simultaneous");
  expect(standing.conclusion).toContain("since changed");
  expect(once.conclusion).toContain("more than the agreement");
  expect(missing.conclusion).toContain("unknown");
  const uses = example.links.filter(([, inputs]) => inputs.includes("R-7"));
  expect(uses.map(([id]) => id)).toEqual(example.layouts.map(place => place.ref));
  expect(example.links.find(([id]) => id === "R-7")).toEqual(["R-7", "GA-12 + GA-19", ""]);
});
