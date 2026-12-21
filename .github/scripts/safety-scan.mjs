// Repository-wide safety scan for the required `harness` check.
// Runs on every change (including doc-only changes) against git-tracked files.
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CONFLICT_LEFT = "<".repeat(7) + " ";
const CONFLICT_MID = "=".repeat(7);
const CONFLICT_RIGHT = ">".repeat(7) + " ";
const CONFLICT_BASE = "|".repeat(7) + " ";

const PRIVATE_KEY_RE = new RegExp(
  "^" + "-".repeat(5) + "BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY" + "-".repeat(5),
  "m",
);

const TOKEN_PATTERNS = [
  {
    name: "GitHub token",
    re: new RegExp("\\b" + "(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\\b"),
  },
  { name: "OpenAI API key", re: new RegExp("\\b" + "sk-(?:proj-)?[A-Za-z0-9_-]{32,}\\b") },
  { name: "AWS access key", re: new RegExp("\\b" + "AKIA[0-9A-Z]{16}\\b") },
];

const FORBIDDEN_PATHS = [
  {
    re: /^(?:apps\/desktop|dist|node_modules|coverage|\.agents|\.claude|\.t3)(?:\/|$)/,
    reason: "retired product, generated output or active profile",
  },
  {
    re: /(^|\/)(?:\.t3|\.agents|\.claude|state\.sqlite|sessions|\.env)(\/|$)/,
    reason: "profile or session state",
  },
  { re: /^frontend\/desk\/catalog\.json$/, reason: "generated Library material" },
  { re: /\.(?:sqlite3?|zip|tgz|dmg|asar|exe)$/i, reason: "archive, database or executable" },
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

function isBinary(buf) {
  const limit = Math.min(buf.length, 8192);
  for (let i = 0; i < limit; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

export function scanRepo(rootDir = process.cwd()) {
  const root = resolve(rootDir);
  const raw = execFileSync("git", ["ls-files", "-z"], { cwd: root });
  const files = raw
    .toString("utf8")
    .split("\0")
    .filter((entry) => entry.length > 0);

  const findings = [];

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
      findings.push(`${rel}: missing tracked file`);
      continue;
    }
    if (!stat.isFile()) {
      findings.push(`${rel}: expected a regular file`);
      continue;
    }

    const buf = readFileSync(abs);
    if (isBinary(buf)) {
      findings.push(`${rel}: unexpected binary input`);
      continue;
    }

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
