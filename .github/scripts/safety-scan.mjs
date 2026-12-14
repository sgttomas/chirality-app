// Repository-wide safety scan for the required `harness` check.
// Runs on every change (including doc-only changes) against git-tracked files.
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { readEnginePins } from "../../tools/engine_pins.mjs";

const CONFLICT_LEFT = "<".repeat(7) + " ";
const CONFLICT_MID = "=".repeat(7);
const CONFLICT_RIGHT = ">".repeat(7) + " ";
const CONFLICT_BASE = "|".repeat(7) + " ";

const PRIVATE_KEY_RE = new RegExp(
  "^" + "-".repeat(5) + "BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY" + "-".repeat(5),
  "m",
);

const TOKEN_PATTERNS = [
  { name: "GitHub token", re: new RegExp("\\b" + "(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\\b") },
  { name: "OpenAI API key", re: new RegExp("\\b" + "sk-(?:proj-)?[A-Za-z0-9_-]{32,}\\b") },
  { name: "AWS access key", re: new RegExp("\\b" + "AKIA[0-9A-Z]{16}\\b") },
];

const FORBIDDEN_PATHS = [
  { re: /^apps\/desktop\/src-tauri\/(?:library(?:\/|$)|\.library-staging-)/, reason: "staged Library tree" },
  { re: /^apps\/desktop\/src-tauri\/(?:codex(?:\/|$)|\.codex-staging-)/, reason: "staged Codex tree" },
  { re: /(^|\/)\.codex(\/|$)/, reason: "Codex home" },
  { re: /(^|\/)codex-package-[^/]+\.tar\.gz$/, reason: "Codex archive" },
  { re: /(^|\/)chirality-library-[^/]+\.tar(\.gz)?$/, reason: "Library archive" },
  { re: /^pkg(\/|$)/, reason: "unpacked Codex package" },
  { re: /(^|\/)auth\.json$/, reason: "Codex credential file" },
  { re: /(^|\/)(?:rollout-[^/]+|history)\.jsonl$/, reason: "Codex session record" },
  { re: /(^|\/)\.env($|\.(?!example$|sample$|template$))/, reason: "environment secret file" },
  { re: /\.(?:pem|key|p12|pfx|jks|keystore)$/i, reason: "private key or keystore file" },
  { re: /(^|\/)id_(?:rsa|ed25519|ecdsa)$/, reason: "SSH private key file" },
];

const PIN_FILES = {
  cargoToml: "apps/desktop/src-tauri/Cargo.toml",
  cargoLock: "apps/desktop/src-tauri/Cargo.lock",
  npmPackage: "apps/desktop/package.json",
  npmLock: "apps/desktop/package-lock.json",
};

function isBinary(buf) {
  const limit = Math.min(buf.length, 8192);
  for (let i = 0; i < limit; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

export function checkEnginePins(root, trackedSet) {
  const missing = Object.values(PIN_FILES).filter((path) => !trackedSet.has(path));
  if (missing.length) return [`engine pins incomplete; missing tracked file(s): ${missing.join(", ")}`];
  try {
    const files = {};
    for (const [key, path] of Object.entries(PIN_FILES)) {
      const input = resolve(root, path);
      if (!lstatSync(input).isFile()) return [`expected a regular file at ${path}`];
      files[key] = readFileSync(input, "utf8");
    }
    readEnginePins(files);
    return [];
  } catch (error) {
    return [error.message];
  }
}

export function scanRepo(rootDir = process.cwd()) {
  const root = resolve(rootDir);
  const raw = execFileSync("git", ["ls-files", "-z"], { cwd: root });
  const files = raw
    .toString("utf8")
    .split("\0")
    .filter((entry) => entry.length > 0);

  const findings = [];
  const trackedSet = new Set(files);

  for (const rel of files) {
    for (const rule of FORBIDDEN_PATHS) {
      if (rule.re.test(rel)) {
        findings.push(`${rel}: forbidden tracked path (${rule.reason})`);
      }
    }

    const abs = resolve(root, rel);
    let stat;
    try {
      stat = lstatSync(abs);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;

    const buf = readFileSync(abs);
    if (isBinary(buf)) continue;

    const text = buf.toString("utf8");
    const lines = text.split(/\r?\n/);
    let inConflict = false;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.startsWith(CONFLICT_LEFT)) {
        inConflict = true;
        findings.push(`${rel}:${i + 1}: merge conflict marker`);
      } else if (inConflict && (line === CONFLICT_MID || line.startsWith(CONFLICT_BASE))) {
        findings.push(`${rel}:${i + 1}: merge conflict marker`);
      } else if (line.startsWith(CONFLICT_RIGHT)) {
        inConflict = false;
        findings.push(`${rel}:${i + 1}: merge conflict marker`);
      }
      for (const { name, re } of TOKEN_PATTERNS) {
        if (re.test(line)) {
          findings.push(`${rel}:${i + 1}: committed ${name}`);
        }
      }
    }

    if (PRIVATE_KEY_RE.test(text)) {
      findings.push(`${rel}: private key header`);
    }
  }

  findings.push(...checkEnginePins(root, trackedSet));

  return { filesChecked: files.length, findings };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2] || process.cwd();
  const { filesChecked, findings } = scanRepo(target);
  if (findings.length > 0) {
    for (const finding of findings) {
      console.error(`safety-scan: FAIL: ${finding}`);
    }
    process.exit(1);
  }
  console.log(`safety-scan: ok (${filesChecked} tracked files checked)`);
}
