// Classifies a change as doc-only vs code (fail-closed to code=true).
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ZERO_SHA = /^0+$/;
const HEX_SHA = /^[0-9a-f]{40}$/i;

// Explicit allowlist of strictly non-build-input documentation paths.
// Anything outside this allowlist (including Vite public assets, src,
// src-tauri, licenses, scripts, workflows) takes the code route.
export function isDocOnlyPath(relPath) {
  if (typeof relPath !== "string" || relPath.length === 0) return false;
  if (/^LICENSE(\.[^/]+)?$/.test(relPath)) return true;
  if (/^[^/]+\.md$/.test(relPath)) return true;
  if (relPath === "apps/desktop/README.md") return true;
  if (/^docs\/.+\.md$/.test(relPath)) return true;
  return false;
}

export function classifyFiles(files) {
  if (!Array.isArray(files) || files.length === 0) {
    return { code: true, reason: "no changed files detected (fail-closed)" };
  }
  const nonDoc = files.filter((file) => !isDocOnlyPath(file));
  if (nonDoc.length > 0) {
    const sample = nonDoc.slice(0, 5).join(", ");
    const suffix = nonDoc.length > 5 ? ` (+${nonDoc.length - 5} more)` : "";
    return { code: true, reason: `code/config files changed: ${sample}${suffix}` };
  }
  return { code: false, reason: `doc-only change (${files.length} file${files.length === 1 ? "" : "s"})` };
}

function diffNames(rootDir, range) {
  // --no-renames emits both old and new paths so renaming code to a doc path never skips build checks.
  const raw = execFileSync("git", ["diff", "-z", "--no-renames", "--name-only", range], { cwd: rootDir });
  return raw
    .toString("utf8")
    .split("\0")
    .filter((entry) => entry.length > 0);
}

export function classifyFromEnv(env = process.env, rootDir = process.cwd()) {
  const eventName = env.GITHUB_EVENT_NAME || "";

  if (eventName === "pull_request") {
    const baseRef = env.GITHUB_BASE_REF || "";
    if (!baseRef) {
      return { code: true, reason: "pull_request missing GITHUB_BASE_REF (fail-closed)" };
    }
    try {
      const ref = `origin/${baseRef}`;
      execFileSync("git", ["rev-parse", "--verify", ref], { cwd: rootDir, stdio: "ignore" });
      return classifyFiles(diffNames(rootDir, `${ref}...HEAD`));
    } catch {
      return { code: true, reason: `unable to diff against origin/${baseRef} (fail-closed)` };
    }
  }

  if (eventName === "push") {
    const before = env.GITHUB_EVENT_BEFORE || "";
    const sha = env.GITHUB_SHA || "HEAD";
    if (!HEX_SHA.test(before) || ZERO_SHA.test(before)) {
      return { code: true, reason: "push without usable base commit (fail-closed)" };
    }
    try {
      execFileSync("git", ["cat-file", "-e", `${before}^{commit}`], { cwd: rootDir, stdio: "ignore" });
      return classifyFiles(diffNames(rootDir, `${before}..${sha}`));
    } catch {
      return { code: true, reason: `unable to diff ${before}..${sha} (fail-closed)` };
    }
  }

  return { code: true, reason: `event '${eventName || "unknown"}' takes the code route` };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = classifyFromEnv(process.env, process.cwd());
  console.log(`classify-changes: code=${result.code} (${result.reason})`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `code=${result.code}\n`);
  }
}
