// Routine recorded controls. The optional receipt exercise supplies real discovery and the receiving endpoint.
import { chmodSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createElement } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { engineData, ReplayTransport, testHost } from "@chirality/engine-ui/testing";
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
    const first = { path: draft, before: null, after: proposed, prompt: "Draft a check." };
    await fileReview(context, { ...first, allow: false });
    expect(snapshot(active)).toEqual(original);
    expect(snapshot(dirname(draft)).size).toBe(1);
    await fileReview(context, { ...first, allow: true });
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

it("limits the disposable writer to independent project files and a fresh draft", async () => {
  const root = mkdtempSync(join(tmpdir(), "method-locations-"));
  try {
    const project = { id: "test-project", name: "Site", path: join(root, "work") };
    const active = join(project.path, ".chirality/workflows/reconciliation");
    const path = join(active, "WORKFLOW.md");
    const original = join(root, "reference");
    const before = "Earlier method";
    const context = { client: { project }, mount: () => { throw Error("Unexpected view"); } };
    const review = { path, before, after: proposed, prompt: "Review", allow: true };
    mkdirSync(active, { recursive: true });
    writeFileSync(original, before);
    for (const link of [symlinkSync, linkSync]) {
      link(original, path);
      await expect(fileReview(context, review)).rejects.toThrow(/independent regular file/);
      rmSync(path);
      expect(read(original)).toBe(before);
    }
    writeFileSync(path, before);
    await expect(fileReview(context, { ...review, before: "Earlier draft" })).rejects.toThrow(/changed/);
    await expect(fileReview(context, { ...review, path: active + "/../reconciliation/WORKFLOW.md" }))
      .rejects.toThrow(/Unexpected temporary target/);
    expect(read(path)).toBe(before);
    const draft = join(project.path, ".chirality/workflow-drafts/reconciliation/WORKFLOW.md");
    mkdirSync(dirname(draft), { recursive: true });
    writeFileSync(draft, "Keep me");
    await expect(fileReview(context, { ...review, before: null, path: draft })).rejects.toThrow(/occupied/);
    expect(read(draft)).toBe("Keep me");
    rmSync(active, { recursive: true });
    symlinkSync(root, active);
    await expect(fileReview(context, review)).rejects.toThrow(/independent directory/);
    expect(read(original)).toBe(before);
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

it("follows the active request through two long proposals without deciding either", async () => {
  const data = engineData("assignment");
  const [lead, worker] = data.after.threads;
  const base = engineData("file_change").events.find(event => event.type === "pending").request;
  // Identical first ten lines and path, different final line and recipient.
  data.after.pending = [lead, worker].map((thread, i) => {
    const entry = structuredClone(base);
    entry.thread = thread.id;
    entry.id = "patch-" + i;
    entry.request.files[0].diff = proposed + "\nFinal line " + i + "\n";
    return entry;
  });
  const replay = new ReplayTransport(data, () => ({
    ...data.after, account: { state: "signedIn", email: null, plan: null },
  }));
  replay.play();
  const session = new AgentSession(async () => ({
    engine: replay.client, host: testHost, thread: lead.id, panel: "changes",
  }));
  const ui = render(createElement(AgentView, { session, visible: true }));
  await screen.findByRole("region", { name: "Proposed changes" });
  const panel = () => within(screen.getByRole("region", { name: "Proposed changes" }));
  expect(panel().getByText("Final line 0")).toBeVisible();
  expect(panel().queryByText("Final line 1")).toBeNull();
  const nav = within(screen.getByRole("navigation", { name: "Projects" }));
  await act(async () => { fireEvent.click(nav.getByRole("button", { name: /^Piles/ })); });
  expect(session.current().thread).toBe(worker.id);
  expect(panel().getByText("Final line 1")).toBeVisible();
  expect(panel().queryByText("Final line 0")).toBeNull();
  data.events.push({ type: "resolved", request: "patch-1" });
  await act(async () => void replay.play());
  expect(screen.queryByRole("region", { name: "Proposed changes" })).toBeNull();
  expect(replay.answers).toEqual([]);
  expect(replay.reads).toEqual([]);
  expect(replay.sent).toEqual([]);
  ui.unmount();
});
