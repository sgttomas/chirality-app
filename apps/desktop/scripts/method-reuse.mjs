// A labelled variation of file_change drives approval. A disposable stand-in makes the
// exact proposed edit on Allow. Discovery, file previews and dispatch use the public Engine.
import { createHash } from "node:crypto";
import {
  cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect } from "vitest";
import { engineData, ReplayTransport } from "@chirality/engine-ui/testing";
import edition from "../library.json";

const sample = join(process.cwd(), "../../docs/examples/maintenance-access/reconciliation/WORKFLOW.md");
const method = "reconciliation";
const previous = "---\nname: reconciliation\ndescription: Check a layout.\n---\n# Check the drawing\n\nCompare widths on the drawing.\n";
const read = path => readFileSync(path, "utf8");
const sha = value => createHash("sha256").update(value).digest("hex");
const main = () => within(screen.getByRole("main"));
const side = () => within(screen.getByRole("complementary", { name: "Side panel" }));
const click = async target => { await act(async () => { fireEvent.click(target); }); };
const timeout = { timeout: 15_000 };

export function snapshot(root) {
  const info = lstatSync(root);
  if (!info.isDirectory()) throw Error("Expected an independent directory");
  const tree = new Map([["", { mode: info.mode }]]);
  for (const entry of readdirSync(root, { recursive: true }).sort()) {
    const path = join(root, entry);
    const info = lstatSync(path);
    if (info.isDirectory()) tree.set(entry, { mode: info.mode });
    else {
      if (!info.isFile() || info.nlink !== 1) throw Error("Expected an independent regular file: " + entry);
      tree.set(entry, { mode: info.mode, digest: sha(readFileSync(path)) });
    }
  }
  return tree;
}

function checkTarget(project, path, before) {
  const area = before === null ? "workflow-drafts" : "workflows";
  const expected = join(project.path, ".chirality", area, method, "WORKFLOW.md");
  if (path !== expected) throw Error("Unexpected temporary target");
  let folder = project.path;
  for (const part of ["", ".chirality", area, method]) {
    folder = join(folder, part);
    if (!lstatSync(folder).isDirectory()) throw Error("Expected an independent directory");
  }
  if (realpathSync(folder) !== join(realpathSync(project.path), ".chirality", area, method)) {
    throw Error("Unexpected temporary directory");
  }
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (before === null) {
    if (info) throw Error("The draft destination is occupied");
  } else {
    if (!info?.isFile() || info.nlink !== 1) throw Error("Expected an independent regular file");
    if (read(path) !== before) throw Error("The earlier method changed");
  }
  return info;
}

function applyReview(project, path, before, after) {
  const original = checkTarget(project, path, before);
  if (!original) return writeFileSync(path, after, { flag: "wx" });
  // Replace the reviewed directory entry instead of opening an existing file for writing.
  const tmp = mkdtempSync(join(project.path, "reviewed-"));
  try {
    const replacement = join(tmp, "WORKFLOW.md");
    writeFileSync(replacement, after, { flag: "wx", mode: original.mode & 0o777 });
    const current = checkTarget(project, path, before);
    if (current.ino !== original.ino || current.dev !== original.dev) throw Error("The earlier method changed");
    renameSync(replacement, path);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function patch(before, after) {
  if (before === null) return after;
  const old = before.trimEnd().split("\n");
  const next = after.trimEnd().split("\n");
  return [`@@ -1,${old.length} +1,${next.length} @@`, ...old.map(line => "-" + line),
    ...next.map(line => "+" + line), ""].join("\n");
}

function compareLines(diff, before, after) {
  const added = [...diff.querySelectorAll(".diff-add .diff-text")].map(el => el.textContent);
  const removed = [...diff.querySelectorAll(".diff-del .diff-text")].map(el => el.textContent);
  expect(added).toEqual(after.trimEnd().split("\n"));
  expect(removed).toEqual(before === null ? [] : before.trimEnd().split("\n"));
}

export async function fileReview({ client, mount }, { path, before, after, prompt, allow }) {
  const project = client.project;
  checkTarget(project, path, before);
  const file = { path, diff: patch(before, after) };
  const recording = engineData("file_change");
  function adapt(item) {
    if (item.body.kind === "userMessage") item.body.text = prompt;
    if (item.body.kind === "fileChange") item.body.files = [file];
  }
  for (const event of recording.events) {
    if (event.type === "projects") event.projects = [project];
    if (event.type === "thread") event.thread.project = project.id;
    if (event.type === "item") adapt(event.item);
    if (event.type === "pending") event.request.request.files = [file];
  }
  for (const { view } of recording.reads) {
    view.summary.project = project.id;
    for (const turn of view.turns) turn.items.forEach(adapt);
  }
  const replay = new ReplayTransport(recording, s => ({ ...s, projects: [project] }));
  const previews = [];
  const engine = {
    ...replay.client,
    workflows: client.engine.workflows,
    readWorkflow: client.engine.readWorkflow,
    async readFile(projectId, requested) {
      const value = await client.engine.readFile(projectId, requested);
      previews.push({ projectId, requested, value });
      return value;
    },
    async answer(request, answer) {
      await replay.client.answer(request, answer);
      if (request !== "1:0" || answer.kind !== "allow") return;
      const pending = recording.events.find(e => e.type === "pending" && e.request.id === request);
      expect(pending.request.request.files).toEqual([{ path, diff: patch(before, after) }]);
      applyReview(project, path, before, after);
    },
  };
  const ui = await mount({ engine }, false);
  try {
    await act(async () => void replay.play(e => e.type === "projects"));
    await click(screen.getByRole("button", { name: "New thread in " + project.name }));
    fireEvent.change(main().getByRole("textbox"), { target: { value: prompt } });
    await click(main().getByRole("button", { name: "Send" }));
    expect(replay.sent).toMatchObject([{ command: "start_thread", args: {
      project: project.id, message: { text: prompt, workflow: null },
    } }]);
    await act(async () => void replay.play(e => e.type === "pending"));
    const question = within(await screen.findByRole("dialog", { name: "Make these changes?" }));
    expect(question.getByText(relative(project.path, path))).toBeVisible();
    expect(question.getByRole("table")).toHaveTextContent("name: reconciliation");
    await click(main().getByRole("button", { name: /WORKFLOW.md/ }));
    const pending = within(side().getByRole("region", { name: "Proposed changes" }));
    expect(pending.getByText(relative(project.path, path))).toBeVisible();
    expect(pending.getByLabelText("Proposed text").textContent).toBe(file.diff);
    expect(previews).toEqual([]);
    expect(replay.answers).toEqual([]);
    expect(existsSync(path) ? read(path) : null).toBe(before);
    await click(question.getByRole("button", { name: allow ? "Allow" : "Decline" }));
    expect(replay.answers).toEqual([{ request: "1:0", answer: { kind: allow ? "allow" : "decline" } }]);
    if (!allow) {
      // The pinned supplier can still return the completed diff on refusal.
      // Stop before the recording's success message and check the earlier file independently.
      await act(async () => void replay.play(e => e.type === "item" && e.item.body.kind === "fileChange" && e.item.done));
    } else {
      await act(async () => void replay.play());
    }
    const actual = allow ? after : before;
    expect(existsSync(path) ? read(path) : null).toBe(actual);
    await click(main().getByRole("button", { name: /WORKFLOW.md/ }));
    expect(side().getByText("Recorded patches · outcome unverified")).toBeVisible();
    expect(side().queryByRole("region", { name: "Proposed changes" })).toBeNull();
    compareLines(side().getByRole("table"), before, after);
    if (actual === null) return;
    await click(side().getByRole("button", { name: "Preview" }));
    const heading = actual.match(/^# (.+)$/m)[1];
    expect(await side().findByRole("heading", { name: heading }, timeout)).toBeVisible();
    expect(previews).toEqual([{ projectId: project.id, requested: path, value: actual }]);
  } finally {
    ui.unmount();
  }
}

async function tryDraft({ client, mount, requests }, draft) {
  const count = requests.length;
  const prompt = "Local draft trial\nCan crews needing 2.4 m and 3.0 m work together in 3.0 m?\n\n" + draft.trimEnd();
  const ui = await mount(client, false);
  let id;
  try {
    fireEvent.change(main().getByRole("textbox"), { target: { value: prompt } });
    expect(requests).toHaveLength(count);
    await act(async () => {
      fireEvent.click(main().getByRole("button", { name: "Send" }));
      id = await client.result();
    });
    expect(requests).toHaveLength(count + 1);
    const { project, lines } = requests.at(-1);
    expect(project).toBe(true);
    expect(lines).toContain(prompt);
    expect(lines.some(line => line?.startsWith("<workflow>"))).toBe(false);
    const view = await client.engine.readThread(id);
    const items = view.turns.flatMap(turn => turn.items.map(item => item.body));
    expect(items.find(body => body.kind === "userMessage")).toMatchObject({ text: prompt, workflow: null });
    expect(items.find(body => body.kind === "agentMessage").text).toContain("two strips need 5.4 m");
  } finally {
    ui.unmount();
  }
  // The stand-in has no event stream. Reopen the actual thread to see the scripted response.
  const returned = await mount(client, false, id);
  try {
    expect(await main().findByText(/two strips need 5\.4 m/, {}, timeout)).toBeVisible();
    expect(side().getByText("No recorded workflow")).toBeVisible();
  } finally {
    returned.unmount();
  }
}

async function dispatch(context, current, expected, supplied, stage) {
  const { client, mount, verifyRequest, requests } = context;
  const count = requests.length;
  const sent = client.sends.length;
  const first = expected === previous ? edition.tag : "Project";
  client.order(first);
  const ui = await mount(client, false);
  try {
    await click(await screen.findByRole("button", { name: /Workflow/ }, timeout));
    const picker = within(screen.getByRole("group", { name: "Workflow" }));
    const choices = picker.getAllByRole("button", { name: /^Read reconciliation / });
    expect(choices).toHaveLength(2);
    expect(choices[0]).toHaveAccessibleName("Read reconciliation (" + first + ")");
    await click(picker.getByRole("button", { name: "Read reconciliation (" + edition.tag + ")" }));
    expect(await side().findByText(supplied, {}, timeout)).toBeVisible();
    expect(await side().findByText(/coordinates this undertaking and assigns bounded contributions/, {}, timeout)).toBeVisible();
    await click(picker.getByRole("button", { name: "Read reconciliation (Project)" }));
    const heading = expected === previous ? "Check the drawing" : "Revisit an operating assumption";
    expect(await side().findByText(heading, {}, timeout)).toBeVisible();
    expect(side().getByText(current)).toBeVisible();
    await click(picker.getAllByRole("button", { name: /^reconciliation/ }).find(b => within(b).queryByText("Project")));
    const prompt = "Local receipt " + stage;
    fireEvent.change(main().getByRole("textbox"), { target: { value: prompt } });
    expect(requests).toHaveLength(count);
    expect(client.sends).toHaveLength(sent);
    let id;
    await act(async () => {
      fireEvent.click(main().getByRole("button", { name: "Send" }));
      id = await client.result();
    });
    expect(client.sends).toHaveLength(sent + 1);
    expect(client.sends.at(-1)).toMatchObject({ project: client.project.id, message: { workflow: current, text: prompt } });
    expect(requests).toHaveLength(count + 1);
    verifyRequest(requests.at(-1), prompt, current, expected, read(supplied), method);
    const returned = await client.engine.readThread(id);
    expect(returned.summary.project).toBe(client.project.id);
    const message = returned.turns.flatMap(turn => turn.items).find(item => item.body.kind === "userMessage");
    expect(message.body).toMatchObject({ text: prompt, workflow: current });
    return id;
  } finally {
    client.order(edition.tag);
    ui.unmount();
  }
}

export async function exerciseMethod(context) {
  const { client, library } = context;
  const control = snapshot(dirname(library));
  const base = join(client.project.path, ".chirality");
  const active = join(base, "workflows");
  const folder = join(active, method);
  const drafts = join(base, "workflow-drafts", method);
  mkdirSync(folder);
  mkdirSync(drafts, { recursive: true });
  const current = join(folder, "WORKFLOW.md");
  const proposal = join(drafts, "WORKFLOW.md");
  const supplied = join(library, method, "WORKFLOW.md");
  const revision = read(sample);
  writeFileSync(current, previous, { flag: "wx" });
  writeFileSync(join(folder, "source.txt"), "Drawing register, revision 6\n", { flag: "wx" });
  const original = snapshot(active);
  const verifySource = () => expect(snapshot(dirname(library))).toEqual(control);
  const list = async () => (await client.engine.workflows(client.project.id)).map(w => [w.source, w.name, w.id]);
  const initial = await list();
  expect(initial.filter(([, name]) => name === method)).toEqual([
    [library, method, supplied], ["project", method, current],
  ]);
  verifySource();

  const steps = [];
  await fileReview(context, {
    path: proposal, before: null, after: revision, allow: true,
    prompt: "Checking the width misses what the crews agreed to. Draft a correction outside the workflow list.",
  });
  expect(snapshot(active)).toEqual(original);
  expect(await list()).toEqual(initial);
  await expect(client.engine.readWorkflow(client.project.id, proposal)).rejects.toMatchObject({ kind: "notFound" });
  verifySource();
  steps.push("draft outside discovery");
  await tryDraft(context, read(proposal));
  expect(snapshot(active)).toEqual(original);
  expect(await list()).toEqual(initial);
  verifySource();
  steps.push("tried as ordinary text");

  const amendment = {
    path: current, before: previous, after: read(proposal),
    prompt: "Show the proposed change to the project method. Leave the supplied one alone.",
  };
  await fileReview(context, { ...amendment, allow: false });
  expect(snapshot(active)).toEqual(original);
  expect(await list()).toEqual(initial);
  verifySource();
  const first = await dispatch(context, current, previous, supplied, "after refusal");
  expect(snapshot(active)).toEqual(original);
  verifySource();
  steps.push("refused and used prior");

  const saved = join(client.project.path, "prior-version", method);
  const prior = snapshot(folder);
  cpSync(folder, saved, { recursive: true, force: false, errorOnExist: true });
  expect(snapshot(saved)).toEqual(prior);
  expect(read(join(saved, "WORKFLOW.md"))).toBe(previous);
  await fileReview(context, { ...amendment, allow: true });
  const retained = new Map(original);
  retained.set(relative(active, current), { ...original.get(relative(active, current)), digest: sha(revision) });
  expect(snapshot(active)).toEqual(retained);
  expect(await list()).toEqual(initial);
  verifySource();
  const second = await dispatch(context, current, revision, supplied, "after retention");
  expect(second).not.toBe(first);
  const returnToPrior = await context.mount(client, false, first);
  try {
    expect(await side().findByText("Revisit an operating assumption", {}, timeout)).toBeVisible();
    expect(side().getByText(current)).toBeVisible();
    expect(side().getByText("Current file")).toBeVisible();
    expect(main().getByText("Local receipt after refusal", { selector: ".msg-user-text" })).toBeVisible();
  } finally {
    returnToPrior.unmount();
  }
  expect(snapshot(active)).toEqual(retained);
  expect(read(proposal)).toBe(revision);
  expect(snapshot(saved)).toEqual(prior);
  expect(await list()).toEqual(initial);
  verifySource();
  steps.push("retained and used revision");
  return steps;
}
