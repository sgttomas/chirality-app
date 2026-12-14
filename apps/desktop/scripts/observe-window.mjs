import { getIdentifier, getName, getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { appDataDir, resourceDir } from "@tauri-apps/api/path";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { tauriEngine } from "@chirality/engine-ui/tauri";

const input = JSON.parse(document.querySelector("meta[name=observation]").content);
const report = async (event) => {
  const result = await fetch("/observation/" + input.id, { method: "POST", body: JSON.stringify(event) });
  if (!result.ok) throw new Error("Observation refused");
  return result.json();
};
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const progress = (operation) => report({ stage: "progress", operation });

const storage = () => JSON.stringify([localStorage, sessionStorage]);
const button = (name) => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === name);

async function edit(field, value) {
  if (!field?.getClientRects().length || field.readOnly || field.disabled) throw Error("Unavailable study field");
  field.focus();
  if (document.activeElement !== field) throw Error("Study field did not take focus");
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await frame();
  if (field.value !== value) throw Error("Study edit was lost");
}

async function firstEdit(challenge) {
  await progress("first study edit");
  const a = document.querySelector('textarea[aria-label="Account A"]');
  const b = document.querySelector('textarea[aria-label="Account B"]');
  if (a?.value !== "" || b?.value !== "" || button("Sign in")) throw Error("Wrong study entry");
  const before = storage();
  await edit(a, challenge);
  await edit(b, "Companion");
  button("Reverse order").click();
  await frame();
  if (document.querySelector(".accounts textarea") !== b) throw Error("Accounts did not change places");
  await report({ stage: "before", first: a.value, second: b.value, fresh: before === "[{},{}]" });
  button("Agent").click();
  await frame();
  return async () => {
    await progress("return to the scratchpad");
    button("Scratchpad").click();
    await frame();
    if (document.querySelector('textarea[aria-label="Account A"]') !== a || a.value !== challenge || b.value !== "Companion") {
      throw Error("Returning from setup lost work");
    }
    await edit(b, b.value + " revised");
    button("Reverse order").click();
    await frame();
    if (document.querySelector(".accounts textarea") !== a) throw Error("Could not recover original order");
    await report({ stage: "after", first: a.value, second: b.value, unchanged: storage() === before });
  };
}

async function refused(operation, expected) {
  try {
    await operation();
  } catch (error) {
    if (expected.test(String(error))) return true;
    throw error;
  }
  throw new Error("The operation was unexpectedly granted");
}

async function observe() {
  const win = getCurrentWindow();
  if (win.label === "other") {
    await report({ stage: "other", denied: await refused(() => win.isVisible(), /not allowed|denied/i) });
    return;
  }
  const identifier = await getIdentifier();
  const data = await appDataDir();
  const resources = await resourceDir();
  const { width, height } = await win.innerSize();
  const request = await report({ stage: "window", identifier, name: await getName(), version: await getVersion(),
    label: win.label, data, resources, visible: await win.isVisible(), width, height });
  if (!request.challenge) throw new Error("Host paths were not confirmed");
  const deadline = performance.now() + request.remainingMs;
  const root = document.getElementById("root");
  const ping = document.createElement("button");
  let received;
  ping.addEventListener("click", () => { received = request.challenge; }, { once: true });
  ping.click();
  const renderBy = performance.now() + request.remainingMs / 4;
  while (!root?.childElementCount && performance.now() < renderBy) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  await progress("first frame");
  await frame();
  await report({ stage: "responsive", received, visible: await win.isVisible(), rendered: Boolean(root?.childElementCount) });
  if (!root?.childElementCount) return;
  const permission = await refused(() => openPath(input.absent), /not allowed|denied/i);
  const destination = await refused(() => openUrl("chirality-invalid-fixture://no-destination"), /not allowed to open URL/i);
  await report({ stage: "grants", permission, destination });

  const returnToWork = input.study && await firstEdit(request.challenge);
  await progress("supplier snapshot");
  let waiting = false;
  while (performance.now() < deadline) {
    const view = document.querySelector("main.first-use");
    const { harnesses, projects } = await tauriEngine.snapshot();
    const names = { codex: "Codex", claudeCode: "Claude Code", antigravity: "Antigravity" };
    const rows = [...(view?.querySelectorAll(".first-use-harnesses li") ?? [])];
    const visible = element => Boolean(element?.getClientRects().length);
    const choice = Object.hasOwn(names, input.case) ? input.case : "codex";
    const chosen = harnesses.find(h => h.harness === choice);
    const install = chosen.install;
    const row = rows.find(node => node.querySelector(".first-use-harness")?.textContent === names[choice]);
    const empty = input.case === "empty";
    const missing = input.case === "missing";
    const setup = choice === "codex" ? button("Sign in") : row?.querySelector(`button[aria-label="Sign in to ${names[choice]}"]`);
    const installs = Object.fromEntries(harnesses.map(h => [h.harness, h.install.state]));
    const managed = Object.fromEntries(harnesses.map(h => [h.harness, h.managed]));
    const complete = harnesses.length === 3 && rows.length === 3 && harnesses.every(h => {
      const label = names[h.harness];
      const element = rows.find(node => node.querySelector(".first-use-harness")?.textContent === label);
      if (!visible(element) || h.install.state === "checking") return false;
      if (h.install.state !== "notInstalled") return true;
      const action = element.querySelector(`button[aria-label="Install ${label}"]`);
      return visible(action) && !action.disabled;
    });
    const status = row?.querySelector(".faint");
    const failed = install.state === "failed" && visible(status) && status.textContent === install.message;
    const ready = install.state === "ready" && visible(setup) && !setup.disabled && status?.textContent === install.version;
    if (complete && (empty ? install.state === "notInstalled" : missing ? failed : ready)) {
      await progress("visible connection result");
      const content = ready ? setup : status;
      if (!visible(content)) throw new Error("Hidden connection result");
      const selection = window.getSelection();
      selection.selectAllChildren(content);
      if (!selection.toString().trim()) throw new Error("The visible result did not respond to selection");
      selection.removeAllRanges();
      const result = { stage: "connected", connection: install.state, version: install.version,
        enabled: Boolean(setup && !setup.disabled), failureVisible: failed, visible: await win.isVisible(), installs, managed };
      if (!ready || returnToWork) {
        await frame();
        await report(result);
        if (returnToWork) {
          await returnToWork();
          const snapshot = await tauriEngine.snapshot();
          await report({ stage: "idle", projects: snapshot.projects.length,
            threads: snapshot.threads.length, requests: snapshot.pending.length });
        }
        return;
      }
      await progress("initial project list");
      const before = projects.map(item => item.path);
      await progress("project selection");
      if (!input.reopen && before.length === 0) await tauriEngine.addProject(input.project);
      const after = (await tauriEngine.snapshot()).projects;
      const project = after.find((item) => item.path === input.project);
      if (!project) throw new Error("Missing scratch project");
      await progress("workflow discovery");
      const workflows = await tauriEngine.workflows(project.id);
      const roots = [...new Set(workflows.map((workflow) => workflow.source))];
      while (performance.now() < deadline) {
        const current = (await tauriEngine.snapshot()).harnesses.find(h => h.harness === "codex");
        if (current.runtime.state === "failed") throw new Error("Codex could not start after adding the project");
        if (current.runtime.state === "running" && current.runningVersion === install.version) {
          await progress("final frame");
          await frame();
          await report({ ...result, before, after: after.map(item => item.path),
            roots, methods: workflows.map((workflow) => workflow.name) });
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw new Error("Codex did not become ready in this project");
    }
    if (!waiting) {
      await progress("first-use control");
      waiting = true;
    }
    await new Promise((resolve) => setTimeout(resolve, 75));
  }
  throw new Error("The desktop did not reach a connection result");
}

observe().catch((error) => report({ stage: "error", reason: String(error?.kind ?? error).slice(0, 400) }));
