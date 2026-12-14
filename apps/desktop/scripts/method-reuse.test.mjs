// Routine recorded controls. The optional receipt exercise supplies real discovery and the receiving endpoint.
import { chmodSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { testHost } from "@chirality/engine-ui/testing";
import { AgentSession } from "../src/agent";
import { AgentView } from "../src/App";
import { fileReview, snapshot } from "./method-reuse.mjs";

const read = file => readFileSync(file, "utf8");
const proposed = read(join(process.cwd(), "../../docs/examples/maintenance-access/reconciliation/WORKFLOW.md"));

async function mount({ engine }) {
  const session = new AgentSession(async () => ({
    host: testHost,
    engine: { ...engine, snapshot: async () => ({
      ...await engine.snapshot(), account: { state: "signedIn", email: null, plan: null },
    }) },
  }));
  const ui = render(createElement(AgentView, { session, visible: true }));
  await screen.findByRole("navigation", { name: "Projects" });
  return ui;
}

it("keeps the entire prior package on refusal and copies the reviewed proposal only on Allow", async () => {
  const root = mkdtempSync(join(tmpdir(), "method-review-"));
  try {
    const workspace = join(root, ".chirality");
    const active = join(workspace, "workflows");
    const path = join(active, "reconciliation/WORKFLOW.md");
    const draft = join(workspace, "workflow-drafts/reconciliation/WORKFLOW.md");
    const before = "---\nname: reconciliation\ndescription: Check the dimensions.\n---\n# Earlier method\n";
    mkdirSync(dirname(path), { recursive: true });
    mkdirSync(dirname(draft), { recursive: true });
    writeFileSync(path, before);
    const record = join(dirname(path), "basis.csv");
    writeFileSync(record, "ref,date\nD-18,2018-04-16\n");
    const original = snapshot(active);
    const client = {
      project: { id: "test-project", name: "Site", path: root },
      engine: { workflows: async () => [], readFile: async (_, file) => read(file) },
    };
    const context = { client, mount };
    await fileReview(context, { path: draft, before: null, after: proposed, allow: true, prompt: "Draft a check." });
    expect(snapshot(active)).toEqual(original);
    expect(read(draft)).toBe(proposed);
    const proposal = { path, before, after: read(draft), prompt: "Compare the project methods." };
    await fileReview(context, { ...proposal, allow: false });
    expect(snapshot(active)).toEqual(original);
    await fileReview(context, { ...proposal, allow: true });
    expect(read(path)).toBe(proposed);
    expect(read(record)).toBe("ref,date\nD-18,2018-04-16\n");
    expect(read(draft)).toBe(proposed);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it("detects a lost, added, linked or changed companion independently of the workflow text", () => {
  const root = mkdtempSync(join(tmpdir(), "method-inventory-"));
  try {
    const file = join(root, "WORKFLOW.md");
    writeFileSync(file, proposed);
    const companion = join(root, "basis.tsv");
    writeFileSync(companion, "reference");
    chmodSync(companion, 0o644);
    const original = snapshot(root);
    chmodSync(companion, 0o744);
    expect(snapshot(root)).not.toEqual(original);
    chmodSync(companion, 0o644);
    writeFileSync(companion, "different");
    expect(snapshot(root)).not.toEqual(original);
    rmSync(companion);
    expect(snapshot(root)).not.toEqual(original);
    for (const link of [symlinkSync, linkSync]) {
      link(file, companion);
      expect(() => snapshot(root)).toThrow(/independent regular file/);
      rmSync(companion);
    }
    writeFileSync(companion, "reference");
    chmodSync(companion, 0o644);
    const extra = join(root, "extra");
    mkdirSync(extra);
    expect(snapshot(root)).not.toEqual(original);
    rmSync(extra, { recursive: true });
    expect(snapshot(root)).toEqual(original);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
