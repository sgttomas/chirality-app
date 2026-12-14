import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { zstdDecompressSync } from "node:zlib";
import { createElement } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { createEngineClient, remember } from "@chirality/engine-ui";
import { codexAccount, testHost } from "@chirality/engine-ui/testing";
import { AgentSession } from "../src/agent";
import { AgentView } from "../src/App";
import { Study } from "../src/study/Study";
import edition from "../library.json";
import { comparePatches, compareReopened, patchRequest } from "./patch-receipt.mjs";
import { exerciseMethod } from "./method-reuse.mjs";

const { RECEIPT_ROOT: root, RECEIPT_BIN: binary, RECEIPT_INPUTS: inputs } = process.env;
const name = "software-prd";
const read = file => readFileSync(file, "utf8");
const timeout = { timeout: 15_000 };

function localReceiver(requests, results) {
  const server = createServer(async (req, res) => {
    if (req.method !== "POST" || !req.url.split("?")[0].endsWith("/responses")) {
      res.writeHead(404).end();
      return;
    }
    const chunks = [];
    for await (const part of req) chunks.push(part);
    const data = Buffer.concat(chunks);
    const body = JSON.parse(req.headers["content-encoding"] === "zstd" ? zstdDecompressSync(data) : data);
    const lines = body.input.filter(item => item.role === "user").flatMap(item => item.content.map(piece => piece.text));
    const project = lines.some(line => line?.includes("<cwd>" + join(root, "project") + "</cwd>"));
    requests.push({ lines, project });
    const id = "receipt_" + requests.length;
    const patch = patchRequest(body, lines, results);
    const response = lines.some(line => line?.startsWith("Local draft trial\n"))
      ? "For simultaneous work the two strips need 5.4 m. Check what the crews agreed to."
      : "Local response " + requests.length;
    const item = patch ?? { type: "message", id: "msg_" + id, role: "assistant",
      content: [{ type: "output_text", text: response, annotations: [] }] };
    res.writeHead(200, { "Content-Type": "text/event-stream", Connection: "close", "Cache-Control": "no-store" });
    const emit = (type, event) => res.write("event: " + type + "\ndata: " + JSON.stringify({ type, ...event }) + "\n\n");
    emit("response.created", { response: { id } });
    if (patch === "hold") return;
    emit("response.output_item.added", { output_index: 0, item });
    emit("response.output_item.done", { output_index: 0, item });
    const usage = { input_tokens: 1, input_tokens_details: { cached_tokens: 0 }, output_tokens: 1,
      output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 2 };
    emit("response.completed", { response: { id, usage } });
    res.end();
  });
  server.on("upgrade", (_, socket) => socket.end("HTTP/1.1 426 Upgrade Required\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"));
  return server;
}

async function start(port, library) {
  const codex = process.env.CHIRALITY_TEST_CODEX;
  const env = {
    HOME: root, CFFIXED_USER_HOME: root, TMPDIR: root, CODEX_HOME: join(root, "codex-home"),
    PATH: "/usr/bin:/bin:/usr/sbin:/sbin", NO_PROXY: "127.0.0.1,localhost", no_proxy: "127.0.0.1,localhost",
  };
  for (const key of ["ALL_PROXY", "HTTP_PROXY", "HTTPS_PROXY"]) env[key] = env[key.toLowerCase()] = "http://127.0.0.1:9";
  const child = spawn(binary, [codex, library, String(port)], { cwd: root, env, stdio: ["pipe", "pipe", "inherit"] });
  const stopped = once(child, "close");
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  async function receive() {
    const line = await lines.next();
    if (line.done) throw Error("Engine comparison ended before its reply");
    return JSON.parse(line.value);
  }
  const sends = [];
  const actions = [];
  let action;
  let reverse = false;
  let last;
  async function invoke(command, args = {}) {
    child.stdin.write(JSON.stringify({ command, args }) + "\n");
    const result = await receive();
    if (result.error) throw result.error;
    if (command === "workflows" && reverse) result.value.reverse();
    return result.value;
  }
  const engine = createEngineClient({
    invoke(command, args) {
      const result = invoke(command, args);
      if (command === "start_thread") {
        sends.push(structuredClone(args));
        last = result;
      }
      if (command === "answer" || command === "interrupt") {
        actions.push({ command, args: structuredClone(args) });
        action = result;
      }
      return result;
    },
    // Remount from public reads for each trial. No event fixture supplies the body at dispatch.
    listen: async () => () => {},
  });
  async function stop() {
    child.stdin.end();
    expect(await stopped).toEqual([0, null]);
  }
  try {
    expect(await receive()).toEqual({ ready: true });
    const snapshot = await engine.snapshot();
    const ready = snapshot.harnesses.filter(state => state.install.state === "ready");
    expect(ready).toHaveLength(1);
    expect(ready[0]).toMatchObject({ harness: "codex", managed: false, runtime: { state: "running" },
      runningVersion: ready[0].testedVersion, install: { version: ready[0].testedVersion } });
    expect(ready[0].account.state).not.toBe("signedIn");
    expect(snapshot.projects).toHaveLength(1);
    const project = snapshot.projects[0];
    expect(project.path).toBe(join(root, "project"));
    return { engine, project, sends, actions, action: () => action, result: () => last, stop,
      order: first => { reverse = first === "Project"; } };
  } catch (error) {
    child.stdin.end();
    await stopped;
    throw error;
  }
}

async function mount(client, study, thread) {
  const { engine } = client;
  // The same simulated signed-in view used by the recorded caller. The supplier has no account.
  const session = new AgentSession(async () => ({
    engine: { ...engine, snapshot: async () => codexAccount(await engine.snapshot(), { state: "signedIn", email: null, plan: null }) },
    host: testHost, thread, panel: thread ? "workflow" : undefined,
  }));
  const ui = render(createElement(study ? Study : AgentView, { session, visible: true }));
  if (study) fireEvent.click(screen.getByRole("button", { name: "Agent" }));
  await screen.findByRole("navigation", { name: "Projects" }, timeout);
  return ui;
}

function checkCatalogue(list, source, directory, required) {
  for (const key of required) {
    const matches = list.filter(method => method.source === source && method.name === key);
    const path = join(directory, key, "WORKFLOW.md");
    if (matches.length !== 1 || matches[0].id !== path || matches[0].path !== path) {
      throw Error("Expected one discoverable method at " + path);
    }
  }
}

async function compareDiscovery(client, library, own, body) {
  const list = () => client.engine.workflows(client.project.id);
  const active = readdirSync(library).filter(entry => existsSync(join(library, entry, "WORKFLOW.md")));
  expect(active).toContain(name);
  const index = JSON.parse(read(join(library, "index.json")));
  expect(index.schema).toBe("chirality-method-index/v1");
  expect(index.methods.map(method => method.name).sort()).toEqual(active.sort());
  const supplied = (await list()).filter(method => method.source !== "project");
  expect(supplied).toHaveLength(active.length);
  checkCatalogue(supplied, library, library, active);
  for (const workflow of supplied) {
    const entry = index.methods.find(method => method.name === workflow.name);
    expect(workflow.summary).toBe(entry.description);
    const opened = await client.engine.readWorkflow(client.project.id, workflow.id);
    expect(opened.workflow).toEqual(workflow);
    expect(Buffer.from(opened.body)).toEqual(readFileSync(workflow.path));
  }
  // Exercise both failure shapes against the actual reader on disposable project files.
  const directory = join(root, "project/.chirality/workflows");
  const check = methods => checkCatalogue(methods, "project", directory, [name]);
  writeFileSync(own, body);
  check(await list());
  writeFileSync(own, Buffer.concat([Buffer.from(body), Buffer.from([255])]));
  const unreadable = await list();
  expect(() => check(unreadable)).toThrow(/one discoverable method/);
  writeFileSync(own, body);
  const alias = join(directory, "other-folder");
  mkdirSync(alias);
  const second = join(alias, "WORKFLOW.md");
  writeFileSync(second, body);
  const ambiguous = await list();
  expect(() => check(ambiguous)).toThrow(/one discoverable method/);
  unlinkSync(second);
  check(await list());
  return active.length;
}

function verifyRequest({ lines, project }, prompt, path, body, excluded, method = name) {
  expect(project).toBe(true);
  const selected = lines.filter(line => line?.startsWith("<workflow>"));
  expect(lines.filter(line => line === prompt)).toHaveLength(1);
  expect(lines.join("\n")).not.toContain(excluded.trim());
  expect(selected).toEqual(["<workflow>\n<name>" + method + "</name>\n<path>" + path + "</path>\n" + body.trimEnd() + "\n</workflow>"]);
}

it("compares preview, receipt and restored history on the pinned supplier", { timeout: 180_000 }, async () => {
  const library = join(inputs, "library", edition.tag, "workflows");
  const folder = join(root, "project/.chirality/workflows", name);
  mkdirSync(folder, { recursive: true });
  const own = join(folder, "WORKFLOW.md");
  const supplied = join(library, name, "WORKFLOW.md");
  const reference = read(supplied);
  const projectBody = version => "---\nname: " + name + "\ndescription: Synthetic local method\n---\n# Check access\n\n" + version + "\n";
  const requests = [];
  const observations = [];
  const results = [];
  const receiver = localReceiver(requests, results);
  receiver.listen(0, "127.0.0.1");
  await once(receiver, "listening");
  const port = receiver.address().port;
  let client;
  let saved;
  let methodsChecked;
  let patches;
  let reuse;
  try {
    client = await start(port, library);
    methodsChecked = await compareDiscovery(client, library, own, projectBody("Discovery control."));
    remember({ values: { model: "gpt-6.2-sol", effort: "low" }, access: "readOnly" });
    const cases = [
      ["Project", "Project", "same"], [edition.tag, "Project", "changed"],
      ["Project", edition.tag, "same"], [edition.tag, edition.tag, "same"],
      [edition.tag, "Project", "deleted"],
    ];
    for (const [first, source, change] of cases) {
      writeFileSync(own, projectBody("Use the earlier access plan."));
      const preview = read(own);
      const path = source === "Project" ? own : supplied;
      const count = requests.length;
      const sent = client.sends.length;
      client.order(first);
      const ui = await mount(client, first === "Project");
      fireEvent.click(await screen.findByRole("button", { name: /Workflow/ }, timeout));
      const picker = within(screen.getByRole("group", { name: "Workflow" }));
      const methods = picker.getAllByRole("button", { name: /^Read software-prd / });
      expect(methods).toHaveLength(2);
      expect(methods[0]).toHaveAccessibleName("Read " + name + " (" + first + ")");
      for (const [label, location, marker] of [
        ["Project", own, "Use the earlier access plan."], [edition.tag, supplied, "Develop a software product requirements document"],
      ]) {
        fireEvent.click(picker.getByRole("button", { name: "Read " + name + " (" + label + ")" }));
        const panel = within(screen.getByRole("complementary", { name: "Side panel" }));
        expect(await panel.findByText(marker, {}, timeout)).toBeVisible();
        expect(panel.getByText(location)).toBeVisible();
      }
      const choice = picker.getAllByRole("button", { name: /^software-prd/ }).find(b => within(b).queryByText(source));
      fireEvent.click(choice);
      const prompt = "Local receipt " + sent;
      fireEvent.change(within(screen.getByRole("main")).getByRole("textbox"), { target: { value: prompt } });
      expect(requests).toHaveLength(count);
      expect(client.sends).toHaveLength(sent);
      if (change === "changed") writeFileSync(own, projectBody("Use the new operating terms."));
      if (change === "deleted") unlinkSync(own);
      let result;
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        result = await client.result().catch(error => error);
      });
      expect(client.sends).toHaveLength(sent + 1);
      expect(client.sends.at(-1)).toMatchObject({ project: client.project.id, harness: "codex", message: { text: prompt, workflow: path } });
      if (change === "deleted") {
        expect(result).toMatchObject({ kind: "notFound", what: expect.stringContaining(own) });
        expect(screen.getByRole("alert")).toHaveTextContent("Not found");
        expect(requests).toHaveLength(count);
      } else {
        expect(typeof result).toBe("string");
        expect(requests).toHaveLength(count + 1);
        const current = read(path);
        verifyRequest(requests.at(-1), prompt, path, current, source === "Project" ? reference : preview);
        if (change === "changed") {
          expect(current).not.toBe(preview);
          expect(requests.at(-1).lines.join("\n")).not.toContain(preview.trim());
          saved = result;
        }
      }
      expect(read(supplied)).toBe(reference);
      observations.push({ first, source, change, receipts: requests.length - count });
      ui.unmount();
    }
    await client.stop();
    client = null;
    writeFileSync(own, projectBody("Later instructions after restart."));
    client = await start(port, library);
    const history = await client.engine.readThread(saved);
    const messages = history.turns.flatMap(turn => turn.items.map(item => item.body));
    const earlier = messages.find(item => item.kind === "userMessage");
    expect(earlier.workflow).toBe(own);
    expect(earlier.text).toBe("Local receipt 1");
    expect(JSON.stringify(earlier)).not.toContain("Use the new operating terms.");
    expect(JSON.stringify(earlier)).not.toContain("Later instructions after restart.");
    const returned = await mount(client, true, saved);
    const panel = within(screen.getByRole("complementary", { name: "Side panel" }));
    expect(await panel.findByText("Later instructions after restart.", {}, timeout)).toBeVisible();
    expect(panel.getByText("Current file")).toBeVisible();
    expect(panel.getByText(own)).toBeVisible();
    expect(panel.queryByText("Use the new operating terms.")).toBeNull();
    returned.unmount();
    // A deleted project method can still have a retained path. Its namesake must not replace it.
    unlinkSync(own);
    const methods = await client.engine.workflows(client.project.id);
    expect(methods.filter(method => method.name === name).map(method => method.id)).toEqual([supplied]);
    await expect(client.engine.readWorkflow(client.project.id, own)).rejects.toMatchObject({ kind: "notFound" });
    const afterRemoval = await client.engine.readThread(saved);
    expect(afterRemoval.turns.flatMap(turn => turn.items).find(item => item.body.kind === "userMessage").body)
      .toEqual(earlier);
    const missing = await mount(client, false, saved);
    const prior = within(screen.getByRole("main"));
    expect(await prior.findByText(earlier.text, { selector: ".msg-user-text" }, timeout)).toBeVisible();
    const recorded = await prior.findByRole("button", { name: "Recorded workflow · " + name + "/WORKFLOW.md" }, timeout);
    expect(recorded).toHaveAttribute("title", own);
    const emptyPanel = () => within(screen.getByRole("complementary", { name: "Side panel" }));
    expect(emptyPanel().getByText("Workflow unavailable")).toBeVisible();
    expect(emptyPanel().getByText(own)).toBeVisible();
    expect(emptyPanel().queryByText(supplied)).toBeNull();
    missing.unmount();

    // Labelled gap in a copy of the public read. Leave the real supplier history untouched.
    writeFileSync(own, projectBody("Another version that cannot establish the earlier choice."));
    const live = client.engine;
    const gap = { ...live, readThread: async id => {
      const view = await live.readThread(id);
      for (const turn of view.turns) {
        for (const item of turn.items) if (item.body.kind === "userMessage") item.body.workflow = null;
      }
      return view;
    } };
    const omitted = await mount({ engine: gap }, true, saved);
    expect(await within(screen.getByRole("main")).findByText(earlier.text, { selector: ".msg-user-text" }, timeout)).toBeVisible();
    expect(screen.getByRole("main").querySelector(".chip--workflow")).toBeNull();
    expect(emptyPanel().getByText("No recorded workflow")).toBeVisible();
    expect(emptyPanel().queryByRole("heading")).toBeNull();
    omitted.unmount();
    expect(requests).toHaveLength(4);
    expect(read(supplied)).toBe(reference);
    expect(client.sends).toHaveLength(0);
    const edits = await comparePatches(client, results, mount);
    await client.stop();
    client = null;
    client = await start(port, library);
    patches = await compareReopened(client, edits, mount);
    reuse = await exerciseMethod({ client, requests, library, mount, verifyRequest });
  } finally {
    try {
      if (client) await client.stop();
    } finally {
      receiver.close();
      receiver.closeAllConnections();
    }
  }
  writeFileSync(join(root, "observations.json"), JSON.stringify({ methodsChecked, observations, patches, reuse }), { flag: "wx" });
});
