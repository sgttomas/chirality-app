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

  await progress("supplier snapshot");
  let waiting = false;
  while (performance.now() < deadline) {
    const view = document.querySelector("main.first-use");
    const setup = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "Sign in");
    const failed = document.querySelector(".first-use-error, .first-use [role=alert]");
    const { codex } = await tauriEngine.snapshot().catch((error) => {
      if (error?.kind !== "codexUnavailable") throw error;
      return { codex: { state: "failed" } };
    });
    if (view && (codex.state === "ready" && setup && !setup.disabled || codex.state === "failed" && failed)) {
      await progress("visible connection result");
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
        return;
      }
      await progress("initial project list");
      const before = (await tauriEngine.snapshot()).projects.map(item => item.path);
      await progress("project selection");
      if (!input.reopen && before.length === 0) await tauriEngine.addProject(input.project);
      const projects = (await tauriEngine.snapshot()).projects;
      const project = projects.find((item) => item.path === input.project);
      if (!project) throw new Error("Missing scratch project");
      await progress("workflow discovery");
      const workflows = await tauriEngine.workflows(project.id);
      const roots = [...new Set(workflows.map((workflow) => workflow.source))];
      await progress("final frame");
      await frame();
      await report({ stage: "connected", connection: codex.state, version: codex.version,
        enabled: Boolean(setup && !setup.disabled), failureVisible: Boolean(failed && failed.textContent.trim()),
        visible: await win.isVisible(), before, after: projects.map(item => item.path),
        roots, methods: workflows.map((workflow) => workflow.name) });
      return;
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
