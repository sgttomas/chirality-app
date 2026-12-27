import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { matchesGlob, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import ts from "@typescript/typescript6";
import { parse as csv } from "csv-parse/sync";

const expected = [
  "actions/checkout@v4",
  "node .github/scripts/classify-changes.mjs",
  "node .github/scripts/safety-scan.mjs",
  "actions/setup-node@v4",
  "npm ci --ignore-scripts --no-audit --no-fund",
  "npm run project",
  'npm run inputs -- "$RUNNER_TEMP/inputs"',
  "npm run direct",
  'if [ "$FULL" = true ]; then\n  npm run frontend -- --check --full\nelse\n  npm run frontend -- --check\nfi',
];
const route = "steps.changes.outputs.code == 'true'";

export function checkWorkflows(checks, nightly, scopes) {
  const jobs = parse(checks).jobs;
  const nightlyJobs = parse(nightly).jobs;
  const harness = jobs.harness;
  const later = nightlyJobs.nightly;
  for (const [job, name] of [
    [jobs["report-main-failure"], "harness"],
    [nightlyJobs["report-failure"], "nightly"],
  ]) {
    assert.equal(job?.needs, name);
    assert.equal(
      job.if,
      `always() && github.ref == 'refs/heads/main' && (needs.${name}.result == 'failure' || needs.${name}.result == 'cancelled')`,
    );
    assert.equal(job.permissions.issues, "write");
    assert(job.steps.some((step) => step.run?.includes("gh issue create")));
  }
  assert.equal(harness.name, "harness");
  assert(!harness.if && !harness["continue-on-error"] && !harness.strategy);
  assert.equal(harness.steps.length, expected.length);
  const warrants = [
    ...checks.matchAll(/^      # Warrant: (DEL-\d\d-\d\d)\/(AC-\d{3}) — (.+)\n      - /gm),
  ];
  assert.equal(warrants.length, expected.length);
  harness.steps.forEach((step, i) => {
    assert.equal((step.run ?? step.uses).trim(), expected[i], "Unexpected harness step " + (i + 1));
    assert.equal(step.if, i < 6 ? undefined : route);
    assert(!step["continue-on-error"] && !step["working-directory"] && !step.shell);
    const [, id, criterion, reason] = warrants[i];
    assert.equal(id, "DEL-11-02");
    assert.equal(criterion, i < 6 ? "AC-001" : "AC-002");
    assert(
      reason.trim() && scopes.get(id)?.includes("- **" + criterion + "** — "),
      "Unresolved warrant " + id + "/" + criterion,
    );
  });
  assert.equal(harness.steps[1].id, "changes");
  assert.equal(harness.steps.at(-1).env.FULL, "${{ steps.changes.outputs.full }}");
  assert.equal(harness.steps[0].with["persist-credentials"], false);
  assert.equal(later.name, "nightly");
  const setup = later.steps.find((step) => step.run?.includes("npm run inputs"));
  assert.equal(setup?.run.trim(), [expected[2], expected[4], expected[5], expected[6]].join("\n"));
  assert.equal(setup.if, "steps.gate.outputs.run == 'true'");
  const suite = later.steps.find((step) => step.run?.includes("npm run frontend"));
  assert.equal(suite?.run.trim(), "npm run direct\nnpm run frontend -- --check --full");
  assert.equal(suite.if, "steps.gate.outputs.run == 'true'");
  assert(
    !later.if &&
      !later["continue-on-error"] &&
      !later.steps.some((step) => step["continue-on-error"]),
  );
  assert(
    later.steps.some(
      (step) => step.id === "gate" && step.run === "node .github/scripts/nightly-should-run.mjs",
    ),
  );
  assert(later.steps.at(-1).run.includes('test "$(git rev-parse HEAD)" = "$VERIFIED_HEAD"'));
}

function methodDependencies(files, read) {
  for (const path of files.filter((name) => /^frontend\/desk\/.*(?<!\.test)\.tsx?$/.test(name))) {
    for (const { fileName } of ts.preProcessFile(read(path), true, true).importedFiles) {
      const own = /^\.\/[\w.-]+$/.test(fileName);
      assert(
        own || ["react", "jszip", "lucide-react"].includes(fileName),
        path + " depends on " + fileName,
      );
    }
  }
}

export function checkProject(dir) {
  const read = (path) => readFileSync(resolve(dir, path), "utf8");
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
  const files = git("ls-files", "-z").split("\0").filter(Boolean);
  const tracked = new Set(files);
  const scopes = new Map();
  const matches = (path) => files.filter((name) => matchesGlob(name, path));
  const bindings = new Set();
  const edges = new Map();
  for (const file of files.filter((name) => name.endsWith("/deliverable.yaml"))) {
    const { id, needs, code_paths, checks } = parse(read(file));
    assert.match(id, /^DEL-\d\d-\d\d$/);
    const location = "execution/PKG-" + id.slice(4, 6) + "/" + id + "/";
    assert.equal(file, location + "deliverable.yaml");
    const scope = read(location + "ScopeOfWork.md");
    assert(tracked.has(location + "ScopeOfWork.md"));
    assert.equal(
      files.filter((f) => f.startsWith(location)).length,
      2,
      "Unexpected locality contents " + location,
    );
    assert.equal(parse(scope.split("---")[1]).deliverable_id, id);
    assert(Array.isArray(needs) && Array.isArray(code_paths) && Array.isArray(checks));
    scopes.set(id, scope);
    edges.set(id, []);
    for (const need of needs) {
      assert(need.condition?.trim(), file + " empty condition");
      assert(
        /^(?:DEL-\d\d-\d\d|(?:doc|external|package):.+|unknown)$/.test(need.from),
        "Unrecognized need: " + need.from,
      );
      if (need.from.startsWith("DEL-")) {
        if (need.gating !== false) edges.get(id).push(need.from);
        assert(
          tracked.has(
            "execution/PKG-" + need.from.slice(4, 6) + "/" + need.from + "/deliverable.yaml",
          ),
          need.from,
        );
      }
      if (need.from.startsWith("doc:")) assert(tracked.has(need.from.slice(4)), need.from);
      if (need.evidence) {
        const [path, anchor] = need.evidence.split("::");
        assert(tracked.has(path), "Missing evidence " + path);
        if (anchor) {
          const target = read(path);
          if (/^(?:AC|REQ|VER)-\d{3}$/.test(anchor)) {
            assert.equal(
              target.split("\n").filter((line) => line.startsWith("- **" + anchor + "** — "))
                .length,
              1,
              "Bad criterion " + need.evidence,
            );
          } else assert(target.includes(anchor), "Missing reference " + need.evidence);
        }
      }
    }
    for (const pattern of [...code_paths, ...(checks ?? [])]) {
      const paths = matches(pattern);
      assert(paths.length, "Unmatched input " + pattern);
      for (const name of paths) bindings.add(name);
    }
  }
  const complete = new Set();
  const visit = (id, ancestors) => {
    if (complete.has(id)) return;
    assert(!ancestors.includes(id), "Cycle through " + id);
    for (const dep of edges.get(id)) visit(dep, [...ancestors, id]);
    complete.add(id);
  };
  for (const id of edges.keys()) visit(id, []);
  const register = read("execution/_Decomposition/Deliverables.csv");
  const records = csv(register, { columns: true });
  const ids = records.map((row) => row.DeliverableID);
  const phases = new Map(records.map((row) => [row.DeliverableID, Number(row.PhaseHint)]));
  for (const [consumer, suppliers] of edges) {
    for (const supplier of suppliers) {
      assert(
        phases.get(supplier) <= phases.get(consumer),
        "Late prerequisite " + supplier + " for " + consumer,
      );
    }
  }
  const ledger = csv(read("execution/_Decomposition/ScopeLedger.csv"), { columns: true });
  assert.equal(new Set(ledger.map((s) => s.ScopeItemID)).size, ledger.length);
  for (const row of ledger) {
    assert(
      records.some((d) => d.PackageID === row.PackageID),
      "Missing home " + row.ScopeItemID,
    );
    if (row.InOutStatus === "IN") {
      for (const id of row.DeliverableIDs.split(";"))
        assert(ids.includes(id), "Unknown coverage " + id);
    } else {
      assert(["OUT", "TBD"].includes(row.InOutStatus) && !row.DeliverableIDs);
    }
  }
  for (const row of records) {
    const scope = parse(scopes.get(row.DeliverableID)?.split("---")[1]);
    assert.equal(scope.package_id, row.PackageID);
    assert.equal(scope.decomposition_basis, "execution/_Decomposition/DECOMPOSITION.md");
    const mapped = ledger.filter((r) => r.DeliverableIDs.split(";").includes(row.DeliverableID));
    assert.deepEqual(scope.project_scope_refs.toSorted(), row.CoversScopeItems.split(";").sort());
    assert.deepEqual(scope.project_scope_refs.toSorted(), mapped.map((r) => r.ScopeItemID).sort());
    assert.deepEqual(
      scope.package_objective_refs.toSorted(),
      row.SupportsObjectives.split(";").sort(),
    );
    assert.deepEqual(
      scope.package_objective_refs.toSorted(),
      [...new Set(mapped.flatMap((r) => r.ObjectiveIDs.split(";")))].sort(),
    );
  }
  assert.deepEqual(ids.sort(), [...scopes.keys()].sort());
  assert(ids.length > 0);
  for (const path of files) {
    const locality =
      /^execution\/PKG-\d\d\/(DEL-\d\d-\d\d)\/(?:ScopeOfWork\.md|deliverable\.yaml)$/.exec(path);
    if (locality && scopes.has(locality[1])) continue;
    assert(bindings.has(path), "No declared scope for " + path);
  }
  const modules = new Map();
  const owners = [];
  for (const line of read("execution/PRODUCT_STRUCTURE.md").split("\n")) {
    if (!line.startsWith("| MOD-")) continue;
    const [, id, , , , , dependsOn, , standing, , locations] = line.split("|").map((v) => v.trim());
    assert(!modules.has(id), "Duplicate module " + id);
    for (const dep of dependsOn.split(", "))
      assert(dep === "none" || modules.has(dep), "Invalid dependency order for " + id);
    modules.set(id, dependsOn);
    if (standing === "external") continue;
    for (const [, prefix] of locations.matchAll(/`([^`]+\/)`/g)) {
      assert(
        files.some((f) => f.startsWith(prefix)),
        "Empty module " + prefix,
      );
      owners.push(prefix);
    }
  }
  for (const file of files.filter((p) => /^(?:methods|frontend|tools)\//.test(p))) {
    if (["frontend/styles.d.ts", "frontend/upstream.json"].includes(file)) continue;
    assert.equal(
      owners.filter((prefix) => file.startsWith(prefix)).length,
      1,
      "Module ownership " + file,
    );
  }
  const structure = read("execution/PRODUCT_STRUCTURE.md");
  const start = structure.indexOf("## Product Structure\n");
  const main = read("execution/_Decomposition/DECOMPOSITION.md");
  assert(
    start >= 0 && main.includes(structure.slice(start).trimEnd()),
    "Structure differs from the main decomposition",
  );
  const allocation = main.split("\n## Allocation\n")[1]?.split("\n## ")[0] ?? "";
  for (const id of ids)
    assert(allocation.includes("| " + id + " |"), "Missing allocation for " + id);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(
    pkg.scripts.direct,
    "npm run typecheck && npm test && npm run build && npm run test:browser",
  );
  assert.equal(pkg.scripts["test:browser"], "node tests/offline.mjs");
  assert.equal(pkg.scripts.frontend, "node tools/frontend.mjs");
  assert.equal(pkg.scripts.catalog, "node methods/catalog.mjs");
  assert.equal(pkg.scripts.test, "node --test tests/*.test.mjs");
  assert.equal(pkg.scripts.typecheck, "npm run catalog && tsc6 --noEmit");
  assert.equal(pkg.scripts.build, "npm run catalog && node tools/offline.mjs");
  assert.equal(pkg.scripts.inputs, "node tools/inputs.mjs");
  assert.equal(pkg.scripts.verify, "node tools/verify.mjs");
  assert.equal(
    pkg.scripts.project,
    "node .github/scripts/verify-project.mjs && node --test .github/scripts/*.test.mjs",
  );
  const lock = JSON.parse(read("package-lock.json")).packages;
  for (const field of ["dependencies", "devDependencies"]) {
    assert.deepEqual(lock[""][field], pkg[field], "Unmatched " + field);
    for (const [name, version] of Object.entries(pkg[field])) {
      assert.equal(lock["node_modules/" + name].version, version, "Floating package: " + name);
    }
  }
  for (const [name, item] of Object.entries(lock)) {
    if (name)
      assert(
        item.resolved?.startsWith("https://registry.npmjs.org/") && item.integrity,
        "Unverified dependency " + name,
      );
  }
  const guide = read("README.md") + read("tools/README.md");
  for (const path of ["methods/library.json", "frontend/upstream.json"]) {
    const pin = JSON.parse(read(path));
    assert(
      /^[a-f0-9]{40}$/.test(pin.commit) && guide.includes(pin.commit),
      "Undocumented source pin " + path,
    );
  }
  methodDependencies(files, read);
  checkWorkflows(
    read(".github/workflows/checks.yml"),
    read(".github/workflows/nightly.yml"),
    scopes,
  );
  console.log(
    `Verified ${files.length} tracked files, ${scopes.size} scopes, both source pins, the dependency lock and ${expected.length} harness steps.`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  checkProject(process.cwd());
