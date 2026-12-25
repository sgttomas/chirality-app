import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const revision = /^[0-9a-f]{40}$/;
const prose =
  /^(?:README\.md|AGENTS\.md|CLAUDE\.md|init-prompt\.md|docs\/[^/]+\.md|tools\/README\.md|execution\/(?:PRODUCT_STRUCTURE\.md|_Decomposition\/(?:DECOMPOSITION\.md|(?:Deliverables|ScopeLedger|ContextBudgetQA)\.csv)|PKG-\d\d\/DEL-\d\d-\d\d\/(?:ScopeOfWork\.md|deliverable\.yaml)))$/;
const product =
  /^(?:frontend\/|methods\/|tests\/|tools\/|\.github\/|package(?:-lock)?\.json$|tsconfig\.json$|THIRD_PARTY_NOTICES\.md$|LICENSE\.md$|\.gitattributes$|\.gitignore$)/;
const controls =
  /^(?:tests\/(?:frontend-restore|workflow-restart)\.ts|\.github\/|tools\/(?:frontend|assemble|inputs|verify)\.mjs|frontend\/(?:upstream\.json|(?:host|artwork|workbook|document)\/[^/]+\.patch))/;

export function route(files, event = "pull_request") {
  const changed = files.filter((file) => !prose.test(file));
  const unknown = changed.filter((file) => !product.test(file));
  const uncertain = !files.length || unknown.length > 0;
  const full =
    uncertain || event === "workflow_dispatch" || changed.some((file) => controls.test(file));
  return {
    code: full || changed.length > 0,
    full,
    review: true,
    reason: !files.length
      ? "No reliable base or empty change"
      : unknown.length
        ? "Unclassified paths including " + unknown[0]
        : full
          ? "Test the integration boundaries"
          : changed.length
            ? "Product or build input"
            : "Documentation only",
    changed,
  };
}

export function compare(env = process.env, cwd = process.cwd()) {
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const head = git("rev-parse", "HEAD").trim();
  if (env.GITHUB_SHA && env.GITHUB_SHA !== head)
    throw Error("Tested revision differs from the event");
  const event = env.GITHUB_EVENT_NAME;
  const isPull = event === "pull_request" || event === "merge_group";
  const before = isPull ? env.GITHUB_BASE_SHA : env.GITHUB_EVENT_BEFORE;
  if (before && revision.test(before) && !/^0+$/.test(before)) {
    try {
      const base = isPull ? git("merge-base", before, head).trim() : before;
      const files = git("diff", "--no-renames", "--name-only", "-z", base, head, "--")
        .split("\0")
        .filter(Boolean);
      return { base, head, ...route(files, event) };
    } catch {
      /* A missing comparison takes the complete route. */
    }
  }
  return { base: "", head, ...route([], event) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = compare();
  console.log(JSON.stringify(result));
  if (process.env.GITHUB_OUTPUT)
    for (const key of ["base", "head", "code", "full"]) {
      appendFileSync(process.env.GITHUB_OUTPUT, key + "=" + result[key] + "\n");
    }
}
