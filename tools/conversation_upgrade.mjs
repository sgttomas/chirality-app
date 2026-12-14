// The suppliers own their conversations. Only the model responses below are scripted.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { zstdDecompressSync } from "node:zlib";

const [earlier, candidate, codex, claude, agy] = process.argv.slice(2);
assert.ok(earlier && candidate && codex && claude && agy, "Run tools/conversation_upgrade.py");
const suppliers = ["codex", "claudeCode", "antigravity"];
const cases = ["Orchard", "Meadow", "Riverside", "Parkland", "Woodlot", "Lakeshore"].map((name, index) => ({
  harness: suppliers[index % suppliers.length], name, requests: [],
  prompts: ["Scratch project layout " + name + ".", "Scratch project follow-up " + index + ". What was the layout?"],
  replies: ["The proposed layout is " + name + ".", "The earlier layout was " + name + "."],
}));

function respond(res, harness, model, text, id) {
  res.writeHead(200, { "Content-Type": "text/event-stream", Connection: "close", "Cache-Control": "no-store" });
  const emit = (type, event) => res.write("event: " + type + "\ndata: " + JSON.stringify({ type, ...event }) + "\n\n");
  if (harness === "codex") {
    const item = { type: "message", id: "message_" + id, role: "assistant",
      content: [{ type: "output_text", text, annotations: [] }] };
    emit("response.created", { response: { id } });
    emit("response.output_item.added", { output_index: 0, item });
    emit("response.output_item.done", { output_index: 0, item });
    emit("response.completed", { response: { id, usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2,
      input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } } } });
  } else if (harness === "claudeCode") {
    emit("message_start", { message: { id: "msg_" + id, role: "assistant", type: "message", model,
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 30, output_tokens: 0 } } });
    emit("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
    emit("content_block_delta", { index: 0, delta: { type: "text_delta", text } });
    emit("content_block_stop", { index: 0 });
    emit("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 8 } });
    emit("message_stop");
  } else {
    const result = {
      candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP", index: 0 }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 },
    };
    res.write("data: " + JSON.stringify(result) + "\n\n");
  }
  res.end();
}

const server = createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  const harness = path === "/v1/responses" ? "codex" : path === "/v1/messages" ? "claudeCode" :
    path.includes(":streamGenerateContent") ? "antigravity" : null;
  if (req.method !== "POST" || !harness) return res.writeHead(404).end("{}");
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const data = Buffer.concat(chunks);
  const body = JSON.parse(req.headers["content-encoding"] === "zstd" ? zstdDecompressSync(data) : data);
  const entries = (body.input ?? body.messages ?? body.contents).map(({ role, content, parts }) => ({
    role, text: typeof content === "string" ? content : (content ?? parts ?? []).map(p => p.text).join("\n"),
  }));
  // Identify the request by its newest question, independently of which prior exchanges arrived.
  const question = entries.findLast(e => e.role === "user" && e.text.includes("Scratch project "));
  const c = cases.find(test => test.harness === harness && test.prompts.some(p => question?.text.includes(p)));
  // Some suppliers also generate a title. Only the agent's request counts.
  const agent = c && (harness === "codex" || body.tools?.length > 0);
  if (agent) c.requests.push(entries);
  const turn = agent && question.text.includes(c.prompts[1]) ? 1 : 0;
  respond(res, harness, body.model, agent ? c.replies[turn] : "Trial title", "trial_" + cases.indexOf(c) + "_" + turn);
});
server.on("upgrade", (_, socket) =>
  socket.end("HTTP/1.1 426 Upgrade Required\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"));

function checkReceipt(c) {
  const [first, followup] = c.requests;
  assert.equal(c.requests.length, 2, c.harness + " turn requests");
  assert.ok(first.some(e => e.role === "user" && e.text.includes(c.prompts[0])));
  const wanted = [c.prompts[0], c.replies[0], c.prompts[1]];
  const matching = followup.filter(e => wanted.some(text => e.text.includes(text)));
  assert.deepEqual(matching.map(e => e.role),
    ["user", c.harness === "antigravity" ? "model" : "assistant", "user"], c.harness + " follow-up roles");
  for (const [index, text] of wanted.entries()) assert.ok(matching[index].text.includes(text), c.harness + " lost context");
  for (const other of cases.filter(other => other !== c)) {
    assert.ok(![...first, ...followup].some(e => e.text.includes(other.name)), c.harness + " mixed conversations");
  }
}

async function session(root, phase, compare) {
  const home = join(root, "home");
  const port = String(server.address().port);
  const endpoint = "http://127.0.0.1:" + port;
  const env = {
    PATH: "/usr/bin:/bin:/usr/sbin:/sbin", HOME: home, CFFIXED_USER_HOME: home, TMPDIR: join(root, "tmp"),
    TRIAL_PORT: port, TRIAL_PHASE: phase, TRIAL_CODEX: codex, TRIAL_CLAUDE: claude, TRIAL_AGY: agy,
    CODEX_HOME: join(root, "codex-home"), CLAUDE_CONFIG_DIR: join(root, "profile"),
    XDG_CONFIG_HOME: join(root, "config"), XDG_CACHE_HOME: join(root, "cache"),
    GEMINI_DIR: join(home, ".gemini"), GEMINI_API_KEY: "localhost-test-placeholder", GOOGLE_GEMINI_BASE_URL: endpoint,
    ANTHROPIC_BASE_URL: endpoint, ANTHROPIC_API_KEY: "loopback-only", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    DISABLE_AUTOUPDATER: "1", NO_PROXY: "localhost,127.0.0.1,::1", no_proxy: "localhost,127.0.0.1,::1",
  };
  for (const key of ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"]) env[key] = env[key.toLowerCase()] = "http://127.0.0.1:9";
  const child = spawn(phase === "seed" ? earlier : candidate, [], { cwd: root, env, stdio: ["pipe", "pipe", "inherit"] });
  const closed = once(child, "close");
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  async function call(command, args) {
    child.stdin.write(JSON.stringify({ command, ...args }) + "\n");
    const line = await lines.next();
    assert.ok(!line.done, phase + " client exited during " + command);
    return JSON.parse(line.value);
  }
  try {
    const snapshot = await call("snapshot");
    assert.deepEqual(snapshot.harnesses.map(h => h.harness).sort(), suppliers.toSorted());
    for (const { harness, install, managed, runningVersion, testedVersion } of snapshot.harnesses) {
      assert.equal(install.state, "ready", harness + " unavailable");
      assert.equal(managed, false);
      if (runningVersion) assert.equal(runningVersion, install.version);
      if (phase === "seed" || phase === "resume") {
        console.log(phase, harness, install.version, "(Engine tested " + testedVersion + ")");
      }
    }
    await compare(snapshot, call);
  } finally {
    child.stdin.end();
    assert.deepEqual(await closed, [0, null], phase + " client shutdown");
  }
}

function checkRoute(summary, c) {
  assert.ok(summary, c.harness + " conversation absent");
  assert.equal(summary.id, c.thread);
  assert.equal(summary.project, c.project);
  assert.equal(summary.harness, c.harness);
  assert.deepEqual(summary.settings, c.original, c.harness + " changed settings");
}

function checkTurns(view, c, count) {
  checkRoute(view.summary, c);
  assert.equal(view.turns.length, count, c.harness + " turn count");
  for (const [i, turn] of view.turns.entries()) {
    const texts = turn.items.map(item => item.body).filter(b => ["userMessage", "agentMessage"].includes(b.kind));
    assert.deepEqual(texts.map(b => [b.kind, b.text]),
      [["userMessage", c.prompts[i]], ["agentMessage", c.replies[i]]], c.harness + " exchange " + i);
  }
}

async function selections(snapshot, call, project, harness) {
  const options = await call("harness_options", { project, harness });
  const model = options.find(o => o.id === "model");
  if (harness === "codex") {
    const initial = options.find(o => o.id === "effort")?.current;
    const { models } = snapshot.harnesses.find(h => h.harness === harness);
    for (const choice of models) {
      if (choice.id === model.current || choice.isDefault) continue;
      const fallback = choice.defaultEffort ?? choice.efforts[0];
      const effort = choice.efforts.find(level => level !== fallback && level !== initial);
      if (effort) return { model: choice.id, effort };
    }
    assert.fail("Codex needs a non-default model with a distinct reasoning level");
  }
  if (harness === "claudeCode") return { model: "sonnet", effort: "low" };
  return { model: model.choices.find(choice => choice.id !== model.current).id };
}

async function seed(snapshot, call) {
  assert.deepEqual(snapshot.threads, []);
  for (const c of cases) {
    const { harness } = c;
    c.project = snapshot.projects[0].id;
    c.values = await selections(snapshot, call, c.project, harness);
    c.settings = { values: c.values, access: harness === "codex" ? "readOnly" : "unknown" };
    c.thread = await call("start_thread", { project: c.project, harness, text: c.prompts[0], settings: c.settings });
    const view = await call("read_thread", { thread: c.thread });
    c.original = view.summary.settings;
    assert.equal(c.original.access, c.settings.access);
    for (const [key, value] of Object.entries(c.values)) assert.equal(c.original.values[key], value);
    checkTurns(view, c, 1);
  }
  assert.equal(new Set(cases.map(c => c.thread)).size, cases.length);
}

async function reopen(snapshot, call, followup) {
  assert.equal(snapshot.threads.length, cases.length);
  for (const c of cases.toReversed()) {
    const { project, thread, harness, settings } = c;
    assert.equal(snapshot.projects[0].id, project);
    checkRoute(snapshot.threads.find(t => t.id === thread), c);
    checkTurns(await call("read_thread", { thread }), c, followup ? 1 : 2);
    if (harness === "codex") {
      const defaults = await call("harness_options", { project, harness });
      for (const [id, value] of Object.entries(c.values)) {
        const option = defaults.find(o => o.id === id);
        assert.ok(option && option.current !== value, "Codex needs a distinguishable " + id + " on return");
      }
      console.log("Codex non-default model and effort", c.values.model, c.values.effort);
    }
    const options = await call("harness_options", { project, thread, harness });
    for (const [id, value] of Object.entries(c.values)) {
      assert.equal(options.find(o => o.id === id)?.current, value, harness + " restored " + id);
    }
    if (!followup) continue;
    assert.equal(await call("send", { thread, project, harness, text: c.prompts[1], settings }), thread);
    checkTurns(await call("read_thread", { thread }), c, 2);
    checkReceipt(c);
    console.log(harness, "restored its own conversation and continued it in context");
  }
}

const root = mkdtempSync(join(process.cwd(), "trial-"));
try {
  for (const dir of ["project", "codex-home", "state", "empty-state", "profile", "tmp", "home/.gemini/antigravity-cli"]) {
    mkdirSync(join(root, dir), { recursive: true });
  }
  writeFileSync(join(root, "home/.gemini/antigravity-cli/settings.json"),
    JSON.stringify({ auth: { type: "gemini-api-key" }, modelProvider: "gemini" }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  await session(root, "seed", seed);
  await session(root, "empty", async (snapshot, call) => {
    assert.deepEqual(snapshot.threads, []);
    for (const { thread, harness } of cases) {
      assert.equal(await call("absent", { thread }), true, harness + " opened a thread from another App profile");
    }
    assert.deepEqual((await call("snapshot")).threads, []);
  });
  console.log("Fresh App state listed no conversations with the same project and supplier profiles");
  await session(root, "resume", (snapshot, call) => reopen(snapshot, call, true));
  await session(root, "reopen", (snapshot, call) => reopen(snapshot, call, false));
  console.log(cases.length * 2, "turns in", cases.length, "conversations survived another restart");
} finally {
  server.close();
  rmSync(root, { recursive: true, force: true });
}
