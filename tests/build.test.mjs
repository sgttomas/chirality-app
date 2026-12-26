import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { removeDisposable, stage, verify } from "../tools/verify.mjs";
import { sha, exportHost, patchHost } from "../tools/assemble.mjs";
import upstream from "../frontend/upstream.json" with { type: "json" };

function temporary(t) {
  const scratch = mkdtempSync(join(tmpdir(), "chirality-output-"));
  t.after(() => {
    if (!existsSync(scratch)) return;
    for (const entry of readdirSync(scratch, { recursive: true, withFileTypes: true })) {
      if (entry.isDirectory()) chmodSync(join(entry.parentPath, entry.name), 0o700);
    }
    rmSync(scratch, { recursive: true, force: true });
  });
  return scratch;
}

function fixture(t, name = "candidate") {
  const scratch = temporary(t);
  const web = join(scratch, "dist");
  const output = join(scratch, name);
  mkdirSync(join(web, ".vite"), { recursive: true });
  mkdirSync(join(web, "assets"));
  const files = {
    "index.html": '<script type="module" src="/assets/index.js"></script>',
    "third-party-licenses.json": "{}",
    "chirality.svg": "<svg/>",
    ".vite/manifest.json": JSON.stringify({
      "index.html": { file: "assets/index.js", isEntry: true, dynamicImports: ["src/main.tsx"] },
      "src/main.tsx": { file: "assets/main.js", dynamicImports: ["src/chirality/SkillPage.tsx"] },
      "src/chirality/SkillPage.tsx": { file: "assets/Skills.js" },
      unused: { file: "assets/unused-worker.js", isWorkerEntry: true },
    }),
    "assets/index.js": 'import("./main.js")',
    "assets/main.js": "const env = {APP_VERSION:`0.1.17`};",
    "assets/Skills.js": "export const direct=true",
  };
  for (const [path, value] of Object.entries(files)) writeFileSync(join(web, path), value);
  const pack = () => stage(output, web, "b".repeat(40), "<html/>", "licence");
  return { output, web, pack };
}

test("removes a sealed disposable copy after verification", (t) => {
  const { output, pack } = fixture(t, "check");
  pack();
  removeDisposable(join(output, ".."));
  assert.throws(() => readdirSync(output), /ENOENT/);
});

test("refuses a different lock before changing an upstream tree", (t) => {
  const dir = temporary(t);
  writeFileSync(join(dir, "pnpm-lock.yaml"), "edited");
  assert.throws(() => patchHost(dir, process.env.LIBRARY_SOURCE), /dependency lock/);
  assert.deepEqual(readdirSync(dir), ["pnpm-lock.yaml"]);
});

test("release copy checks the independent digest, host, exact content and permissions", (t) => {
  const { output, pack } = fixture(t);
  pack();
  const digest = sha(readFileSync(join(output, "inventory.json")));
  const check = () => verify(output, upstream.version, digest);
  assert.equal(check().app, "b".repeat(40));
  assert.throws(pack, /EEXIST/);
  assert.throws(() => verify(output, upstream.version), /original inventory digest/);
  assert.throws(() => verify(output, "0.1.16", digest), /Desktop changed/);
  assert.throws(() => verify(output, upstream.version, "0".repeat(64)), /Inventory changed/);
  const asset = join(output, "web/assets/Skills.js");
  const bytes = readFileSync(asset);
  chmodSync(asset, 0o600);
  assert.throws(check, /Writable/);
  writeFileSync(asset, "modified");
  chmodSync(asset, 0o400);
  assert.throws(check, /Inventory mismatch/);
  const inventory = join(output, "inventory.json");
  const original = readFileSync(inventory);
  const changed = JSON.parse(original);
  changed.files["web/assets/Skills.js"] = sha("modified");
  chmodSync(inventory, 0o600);
  writeFileSync(inventory, JSON.stringify(changed, null, 2) + "\n");
  chmodSync(inventory, 0o400);
  assert.throws(check, /Inventory changed/);
  chmodSync(inventory, 0o600);
  writeFileSync(inventory, original);
  chmodSync(inventory, 0o400);
  chmodSync(asset, 0o600);
  writeFileSync(asset, bytes);
  chmodSync(asset, 0o400);
  assert.equal(check().digest, digest);
  chmodSync(output, 0o700);
  writeFileSync(join(output, "spare"), "unexpected", { mode: 0o400 });
  chmodSync(output, 0o500);
  assert.throws(check, /Inventory mismatch: spare/);
  chmodSync(output, 0o700);
  rmSync(join(output, "spare"));
  symlinkSync("web", join(output, "second"));
  chmodSync(output, 0o500);
  assert.throws(check, /Linked|Writable/);
});

test("an unreferenced worker can be pruned, a referenced worker cannot", (t) => {
  const { pack, web } = fixture(t);
  writeFileSync(join(web, "assets/Skills.js"), 'new Worker("unused-worker.js")');
  assert.throws(pack, /Missing worker/);
});

test("rejects removal of the actual Skills route even if a chunk remains", (t) => {
  const { pack, web } = fixture(t);
  const path = join(web, ".vite/manifest.json");
  const manifest = JSON.parse(readFileSync(path));
  manifest["src/main.tsx"].dynamicImports = [];
  writeFileSync(path, JSON.stringify(manifest));
  assert.throws(pack, /unreachable/);
});

test("an unrelated commit carrying the expected tag cannot supply the client", async (t) => {
  const directory = temporary(t);
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { cwd: directory },
    );
  git("init", "-q");
  git("commit", "--allow-empty", "-qm", "different source");
  git("tag", "--no-sign", "v" + upstream.version);
  const output = join(directory, "export");
  await assert.rejects(exportHost(directory, output), /tag changed/);
  assert(!existsSync(output));
});

test(
  "verify checks the selected macOS application, version and independent inventory",
  { skip: process.platform !== "darwin" && "requires macOS /usr/libexec/PlistBuddy" },
  (t) => {
    const { output, pack } = fixture(t);
    const digest = pack();
    const app = join(temporary(t), "Test App.app");
    mkdirSync(join(app, "Contents"), { recursive: true });
    const identity = (id, version) =>
      writeFileSync(
        join(app, "Contents/Info.plist"),
        '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>' +
          "<key>CFBundleIdentifier</key><string>" +
          id +
          "</string>" +
          "<key>CFBundleShortVersionString</key><string>" +
          version +
          "</string></dict></plist>",
      );
    const verifyCopy = (hash) =>
      execFileSync(process.execPath, ["tools/verify.mjs", output, hash, app], {
        stdio: "pipe",
        encoding: "utf8",
      });
    identity("com.t3tools.t3code", upstream.version);
    assert(verifyCopy(digest).includes(join(output, "web")));
    assert.throws(() => verifyCopy(""), /original inventory SHA-256/);
    identity("com.t3tools.t3code", "0.1.16");
    assert.throws(() => verifyCopy(digest), /Desktop changed/);
    identity("org.example.unrelated", upstream.version);
    assert.throws(() => verifyCopy(digest), /Different desktop application/);
  },
);
