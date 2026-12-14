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
  const root = document.getElementById("root");
  const ping = document.createElement("button");
  let received;
  ping.addEventListener("click", () => { received = request.challenge; }, { once: true });
  ping.click();
  for (let count = 0; count < 100 && !root?.childElementCount; count++) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  await frame();
  await report({ stage: "responsive", received, visible: await win.isVisible(), rendered: Boolean(root?.childElementCount) });
  if (!root?.childElementCount) return;
  const permission = await refused(() => openPath(input.absent), /not allowed|denied/i);
  const destination = await refused(() => openUrl("chirality-invalid-fixture://no-destination"), /not allowed to open URL/i);
  await report({ stage: "grants", permission, destination });

  const returnToWork = input.study && await firstEdit(request.challenge);
  for (let count = 0; count < 400; count++) {
    const view = document.querySelector("main.first-use");
    const setup = button("Sign in");
    const failed = document.querySelector(".first-use-error, .first-use [role=alert]");
    const { codex } = await tauriEngine.snapshot().catch((error) => {
      if (error?.kind !== "codexUnavailable") throw error;
      return { codex: { state: "failed" } };
    });
    if (view && (codex.state === "ready" && setup && !setup.disabled || codex.state === "failed" && failed)) {
      const content = codex.state === "ready" ? setup : failed;
      if (!content.getClientRects().length) throw new Error("Hidden connection result");
      const selection = window.getSelection();
      selection.selectAllChildren(content);
      if (!selection.toString().trim()) throw new Error("The visible result did not respond to selection");
      selection.removeAllRanges();
      if (codex.state === "failed") {
        await frame();
        await report({ stage: "connected", connection: "failed", enabled: Boolean(setup && !setup.disabled),
          failureVisible: Boolean(failed.textContent.trim()), visible: await win.isVisible() });
        if (returnToWork) await returnToWork();
        return;
      }
      if ((await tauriEngine.snapshot()).projects.length !== 0) throw new Error("Non-isolated host");
      if (returnToWork) {
        await report({ stage: "connected", connection: codex.state, version: codex.version,
          enabled: !setup.disabled, failureVisible: Boolean(failed), visible: await win.isVisible() });
        await returnToWork();
        const snapshot = await tauriEngine.snapshot();
        await report({ stage: "idle", projects: snapshot.projects.length,
          threads: snapshot.threads.length, requests: snapshot.pending.length });
        return;
      }
      await tauriEngine.addProject(input.project);
      const project = (await tauriEngine.snapshot()).projects.find((item) => item.path === input.project);
      if (!project) throw new Error("Missing scratch project");
      const workflows = await tauriEngine.workflows(project.id);
      const roots = [...new Set(workflows.map((workflow) => workflow.source))];
      await frame();
      await report({ stage: "connected", connection: codex.state, version: codex.version,
        enabled: Boolean(setup && !setup.disabled), failureVisible: Boolean(failed && failed.textContent.trim()),
        visible: await win.isVisible(), roots, methods: workflows.map((workflow) => workflow.name) });
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 75));
  }
  throw new Error("The desktop did not reach a connection result");
}

observe().catch((error) => report({ stage: "error", reason: String(error?.kind ?? error).slice(0, 400) }));
