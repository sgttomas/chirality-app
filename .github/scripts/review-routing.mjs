import { readFileSync } from "node:fs";
import { join } from "node:path";

const structure = "execution/PRODUCT_STRUCTURE.md";
const accessCase = "docs/examples/maintenance-access/case.json";
const methodExample = "docs/examples/maintenance-access/reconciliation/WORKFLOW.md";
const app = "apps/desktop/";
const pins = ["package.json", "package-lock.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock"];
const native = ["src-tauri/src/", "src-tauri/icons/", "licenses/"];
const tauri = ["src-tauri/tauri.conf.json", "src-tauri/tauri.release.conf.json", "src-tauri/capabilities/", "src-tauri/permissions/"];
const test = /(?:^|\/)(?:test_[^/]+\.py|[^/]+\.(?:test|spec)\.[^/]+|(?:tests?|fixtures?|expected|snapshots?|__snapshots__)\/)|\.(?:snap|golden)$/;
const markers = JSON.parse(readFileSync(new URL("../../tools/review-markers.json", import.meta.url), "utf8"));
const testNames = new Set([...markers.jsMembers, ...markers.jsOptions, ...markers.jsCalls,
  ...markers.pythonCalls, ...markers.pythonAttributes]);
const directive = new RegExp([
  ...markers.suppressions, "\\b(?:" + [...testNames].join("|") + ")\\b",
  "#!?\\[\\s*(?:cfg_attr|ignore|test|" + markers.rustLints.join("|") + ")\\b",
].join("|"), "i");
const matches = (path, rules) => rules.some((rule) => rule.endsWith("/") ? path.startsWith(rule) : path === rule);

export const readers = {
  structure: [structure, "tools/check_structure.py", "tools/check_web.mjs", "apps/desktop/"],
  entry: ["AGENTS.md", "execution/", "tools/test_project_entry.py"],
  identity: [...pins.map((p) => app + p), app + "src/pin.test.ts", ".github/scripts/safety-scan.mjs",
    "tools/engine_commands.py", "tools/engine_pins.py", "tools/engine_pins.mjs", "tools/engine_pins.d.mts",
    "tools/test_engine_identity.py", "tools/test_engine_pins.py", "tools/verify_engine.py"],
  resources: ["THIRD_PARTY_NOTICES.md", app + "README.md", app + "library.json", app + "codex.json",
    app + "licenses/", app + "src-tauri/icons/", app + "scripts/", ...tauri.map((p) => app + p), app + "src-tauri/build.rs"],
  caller: [app + "index.html", app + "src/", app + "library.json", app + "scripts/workflow-choice.mjs",
    app + "scripts/workflow-choice.test.mjs", app + "scripts/library.mjs", app + "vite.config.ts",
    app + "tsconfig.json", ...pins.map((p) => app + p)],
  controls: [".github/", "tools/", "execution/", "AGENTS.md", "THIRD_PARTY_NOTICES.md", accessCase, methodExample, app],
};

export const moduleInputs = {
  "MOD-01": ["codex.json"],
  "MOD-02": ["library.json"],
  "MOD-03": [...tauri, ...pins],
  "MOD-04": [...pins, "src-tauri/permissions/"],
  "MOD-05": ["work/"],
  "MOD-06": ["index.html", "src/"],
  "MOD-07": [...native, ...tauri, "src-tauri/build.rs"],
};

const companions = {
  "IF-03": ["scripts/patch-receipt.mjs", "scripts/return.test.mjs", "src/history.tsx"],
  "IF-07": ["src-tauri/src/lib.rs"],
  "IF-09": [...pins, "src-tauri/permissions/", "src/", "src-tauri/tests/", "scripts/return.test.mjs",
    "tools/workflow_probe.rs", "tools/workflow_receipt.py", "scripts/workflow-receipt.mjs", "scripts/patch-receipt.mjs",
    "scripts/method-reuse.mjs", "scripts/method-reuse.test.mjs"],
  "IF-11": ["scripts/patch-receipt.mjs", "scripts/method-reuse.mjs", "scripts/method-reuse.test.mjs"],
  "IF-12": ["src/", "src-tauri/tests/", "scripts/method-reuse.mjs", "scripts/method-reuse.test.mjs"],
  "IF-13": [...pins, "scripts/patch-receipt.mjs"],
  "IF-14": ["work/", "src/study/"],
  "IF-15": ["src/study/"],
  "IF-16": ["src/study/", "work/", "scripts/observe-window.mjs", "scripts/check-study.mjs"],
  "IF-18": ["README.md"],
  "IF-19": pins,
  "IF-21": ["src/pin.test.ts"],
  "IF-22": ["src-tauri/permissions/"],
};

export function readStructure(root) {
  const modules = new Set();
  const interfaces = new Map();
  const rows = readFileSync(join(root, structure), "utf8").split("\n");
  for (const row of rows) {
    if (!/^\| (?:MOD|IF)-\d+ \|/.test(row)) continue;
    const fields = row.slice(1, -1).split("|").map((field) => field.trim());
    const id = fields[0];
    if (id.startsWith("MOD-")) {
      if (!moduleInputs[id] || modules.has(id) || fields.length !== 11 || fields[8] !== "yes") {
        throw new Error("Reconcile module and review rules for " + id);
      }
      modules.add(id);
      continue;
    }
    if (fields.length !== 9 || interfaces.has(id)) throw new Error("Reconcile interface " + id);
    const local = [...(companions[id] ?? [])];
    if (fields[5].startsWith("Engine pin ")) local.push(...pins);
    if (/^(?:src-tauri\/|src\/|work\/|index\.html)/.test(fields[5])) local.push(fields[5]);
    const notes = fields[8].split("Routed with:")[1] ?? "";
    for (const input of notes.matchAll(/(?:^|\s)((?:[\w-]+\/)*[\w-]+(?:\/|\.[\w.-]*\w))(?=[.,\s]|$)/g)) {
      local.push(input[1]);
    }
    const paths = local.map((p) => p === "THIRD_PARTY_NOTICES.md" || p.startsWith("tools/") ? p : app + p);
    if (id === "IF-12") paths.push(methodExample);
    interfaces.set(id, paths);
  }
  if (modules.size !== Object.keys(moduleInputs).length || interfaces.size !== 22) {
    throw new Error("Reconcile live and target roots and interfaces with the router");
  }
  return interfaces;
}

export function reviewFor(files, interfaces, changed = new Map(), roots = moduleInputs) {
  const reasons = { checks: [], interfaces: [], scope: [], consequential: [], authority: [] };
  const readersOf = {};
  for (const path of files) {
    const local = path.startsWith(app) ? path.slice(app.length) : "";
    const which = Object.keys(readers).filter((name) => matches(path, readers[name]));
    if (which.length) readersOf[path] = which;
    if (test.test(path) || path === accessCase || path === methodExample || path.startsWith(".github/") || path.startsWith("tools/") || local.startsWith("scripts/")
        || matches(local, [...pins, ...tauri, "src/test-setup.ts", "tsconfig.json", "vite.config.ts", "src-tauri/build.rs",
          "work/package.json", "work/tsconfig.json"])
        || local.endsWith(".rs") || /(?:^|\/)(?:\.?eslint|\.?ruff|\.?clippy|vitest\.config|\.?prettier)/.test(path)) {
      reasons.checks.push({ path, cause: "check, fixture, configuration or embedded test" });
    }
    if (directive.test(changed.get(path) ?? "")) {
      reasons.checks.push({ path, cause: "suppression or test selection" });
    }
    if (/^execution\/PKG-\d{2}\/(?:DEL-01-06|DEL-03-02|DEL-03-04)\/deliverable\.yaml$/.test(path)) {
      reasons.checks.push({ path, cause: "workflow choice reconciliation control" });
    }
    if (path === "execution/PKG-01/DEL-01-08/deliverable.yaml") {
      reasons.checks.push({ path, cause: "verification suite registration" });
    }
    if (path === structure) reasons.interfaces.push({ path, cause: "structure or dependency rule" });
    for (const [id, inputs] of interfaces) {
      if (matches(path, inputs)) reasons.interfaces.push({ path, cause: id });
    }
    if (path.endsWith("/ScopeOfWork.md") || path.startsWith("execution/_Decomposition/") || path === "docs/PRD.md") {
      reasons.scope.push({ path, cause: "scope or criterion" });
    }
    for (const [id, inputs] of Object.entries(roots)) {
      if (matches(local, inputs)) reasons.consequential.push({ path, cause: id });
    }
    if (["AGENTS.md", "CLAUDE.md", "init-prompt.md", "docs/PRD.md", methodExample].includes(path)
        || /(?:^|\/)(?:AGENTS\.md|CLAUDE\.md|agents\/|workflows\/|\.agents\/|CODEOWNERS)/.test(path)
        || path.startsWith("execution/_Decomposition/")) {
      reasons.authority.push({ path, cause: "standing instructions, workflow or ownership" });
    }
  }
  return { required: true, reasons, readers: readersOf };
}
