import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { readStructure, reviewFor } from "./review-routing.mjs";

const sha = /^[a-f0-9]{40}$/;
const sources = /\.(?:[cm]?[jt]sx?|py|rs)$/;
const rust = /^apps\/desktop\/src-tauri\/src\/.*\.rs$/;
const web = /^apps\/desktop\/(?:src|work)\/.*\.tsx?$/;
const known = [
  /^tools\/(?:workflow|conversation)_probe\.rs$/,
  /^tools\/maintenance\/(?:compare\.mjs|package(?:-lock)?\.json)$/,
  /^docs\/examples\/maintenance-access\/case\.json$/,
  /^apps\/desktop\/src\/study\/scratchpad\.css$/,
  /^tools\/review-markers\.json$/,
  /^(?:\.gitignore|AGENTS\.md|CLAUDE\.md|init-prompt\.md|LICENSE\.md|README\.md|THIRD_PARTY_NOTICES\.md)$/,
  /^docs\/.+\.md$/, /^execution\/(?:PRODUCT_STRUCTURE\.md|_Decomposition\/[^/]+\.(?:csv|md)|PKG-\d+\/DEL-\d+-\d+\/(?:ScopeOfWork\.md|deliverable\.yaml))$/,
  /^\.github\/(?:workflows\/(?:checks|nightly)\.yml|scripts\/[^/]+\.mjs)$/, /^tools\/[^/]+\.(?:py|md|mjs|mts|rb)$/,
  /^apps\/desktop\/(?:README\.md|index\.html|(?:codex|library|tsconfig|package|package-lock)\.json|vite\.config\.ts)$/,
  /^apps\/desktop\/work\/(?:package|tsconfig)\.json$/,
  /^apps\/desktop\/(?:scripts\/[^/]+\.mjs|licenses\/codex\/(?:LICENSE|NOTICE))$/,
  /^apps\/desktop\/src-tauri\/(?:\.gitignore|build\.rs|Cargo\.(?:toml|lock)|tauri(?:\.release)?\.conf\.json)$/,
  /^apps\/desktop\/src-tauri\/(?:capabilities\/[^/]+\.json|permissions\/[^/]+\.toml|tests\/.+\.rs|icons\/[^/]+\.(?:png|icns))$/,
  rust, web,
];

export function isDocOnlyPath(path) {
  return typeof path === "string" && /^(?:[^/]+\.md|LICENSE[^/]*|apps\/desktop\/README\.md|docs\/.+\.md)$/.test(path);
}

export function classifyFiles(files, { root = process.cwd(), lines = new Map(), uncertainty = [] } = {}) {
  const uncertain = [...uncertainty];
  if (!Array.isArray(files) || !files.length) {
    files = [];
    if (!uncertain.length) uncertain.push("no changed files detected");
  }
  const unknown = files.filter((path) => !known.some((re) => re.test(path)));
  for (const path of unknown) uncertain.push("unrecognized input " + path);
  const review = reviewFor(files, readStructure(root), lines);
  review.uncertainty = uncertain;
  const affected = new Set(Object.values(review.readers).flat());
  const controls = Boolean(uncertain.length || affected.has("controls") || review.reasons.checks.length);
  const native = files.some((path) => rust.test(path));
  const coverage = Boolean(uncertain.length || native || files.some((path) =>
    web.test(path) && !/\.test\.tsx?$|\/test-setup\.ts$/.test(path)));
  const code = Boolean(controls || coverage || affected.size || files.some((name) => !isDocOnlyPath(name)));
  const reason = uncertain.length ? uncertain.join(", ") :
    code ? "code, configuration or input to " + (Array.from(affected).join(", ") || "the desktop") : "documentation only";
  return { code, controls, native, coverage, review, reason, files };
}

function git(root, ...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

export function classifyFromEnv(env = process.env, root = process.cwd()) {
  const head = git(root, "rev-parse", "--verify", "HEAD^{commit}").trim();
  if (env.GITHUB_SHA && env.GITHUB_SHA !== head) throw Error("The checkout does not match the event revision");
  function fallback(message) {
    return { ...classifyFiles([], { root, uncertainty: [message] }), base: "", head };
  }
  const event = env.GITHUB_EVENT_NAME;
  let base;
  try {
    if (event === "pull_request") {
      const parent = env.GITHUB_BASE_SHA || (env.GITHUB_BASE_REF && "origin/" + env.GITHUB_BASE_REF);
      if (!parent || (env.GITHUB_BASE_SHA && !sha.test(parent))) return fallback("missing comparison base for PR");
      base = git(root, "merge-base", parent, head).trim();
    } else if (event === "push") {
      base = env.GITHUB_EVENT_BEFORE;
      if (!sha.test(base) || /^0+$/.test(base)) return fallback("missing previous main commit");
    } else {
      return fallback("no change base for " + (event || "unknown event"));
    }
    if (!sha.test(base)) return fallback("invalid comparison base");
    const range = [base, head, "--"];
    const args = ["diff", "--no-renames", "--no-ext-diff", "--no-textconv", "--no-color"];
    const files = git(root, ...args, "-z", "--name-only", ...range).split("\0").filter(Boolean);
    const lines = new Map();
    for (const path of files.filter((file) => sources.test(file))) {
      const diff = git(root, "--literal-pathspecs", ...args, "-U0", ...range, path);
      lines.set(path, diff.split("\n").filter((line) => /^[-+](?![-+]{2})/.test(line)).join("\n"));
    }
    return { ...classifyFiles(files, { root, lines }), base, head };
  } catch {
    return fallback("comparison unavailable for " + event);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = classifyFromEnv();
  if (!result.review.required) throw Error("Independent review is mandatory");
  console.log(JSON.stringify(result, null, 2));
  if (process.env.GITHUB_OUTPUT) {
    for (const key of ["code", "controls", "native", "coverage", "base", "head"]) {
      appendFileSync(process.env.GITHUB_OUTPUT, key + "=" + result[key] + "\n");
    }
  }
}
