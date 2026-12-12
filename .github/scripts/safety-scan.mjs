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

const HEX_40 = /^[0-9a-f]{40}$/;

function isBinary(buf) {
  const limit = Math.min(buf.length, 8192);
  for (let i = 0; i < limit; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function lockedCrates(lockText) {
  return lockText
    .split("[[package]]")
    .slice(1)
    .map((block) => ({
      name: /^name = "([^"]+)"/m.exec(block)?.[1],
      source: /^source = "([^"]+)"/m.exec(block)?.[1],
    }));
}

export function checkEnginePins(root, trackedSet) {
  const present = Object.values(PIN_FILES).filter((p) => trackedSet.has(p));
  if (present.length === 0) return [];
  const findings = [];
  if (present.length !== Object.values(PIN_FILES).length) {
    const missing = Object.values(PIN_FILES).filter((p) => !trackedSet.has(p));
    findings.push(`engine pins incomplete; missing tracked file(s): ${missing.join(", ")}`);
    return findings;
  }

  const cargoToml = readFileSync(resolve(root, PIN_FILES.cargoToml), "utf8");
  const cargoLock = readFileSync(resolve(root, PIN_FILES.cargoLock), "utf8");
  const npmPackage = readFileSync(resolve(root, PIN_FILES.npmPackage), "utf8");
  const npmLock = readFileSync(resolve(root, PIN_FILES.npmLock), "utf8");

  const splitInlineEntries = (body) => {
    const entries = [];
    let start = 0;
    let inString = false;
    let bracketDepth = 0;
    for (let i = 0; i < body.length; i += 1) {
      const ch = body[i];
      if (inString) {
        if (ch === "\\" && i + 1 < body.length) {
          i += 1;
        } else if (ch === '"') {
          inString = false;
        }
      } else if (ch === '"') {
        inString = true;
      } else if (ch === "[" || ch === "{") {
        bracketDepth += 1;
      } else if (ch === "]" || ch === "}") {
        bracketDepth = Math.max(0, bracketDepth - 1);
      } else if (ch === "," && bracketDepth === 0) {
        entries.push(body.slice(start, i));
        start = i + 1;
      }
    }
    entries.push(body.slice(start));
    return entries;
  };

  const extractInlineTableBody = (tomlText, depName) => {
    const startRe = new RegExp(`^\\s*${depName}\\s*=\\s*\\{`, "m");
    const m = startRe.exec(tomlText);
    if (!m) return null;
    const openIdx = m.index + m[0].length - 1;
    let inString = false;
    let depth = 0;
    for (let i = openIdx; i < tomlText.length; i += 1) {
      const ch = tomlText[i];
      if (ch === "\n") return null;
      if (inString) {
        if (ch === "\\" && i + 1 < tomlText.length) {
          i += 1;
        } else if (ch === '"') {
          inString = false;
        }
      } else if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          const nl = tomlText.indexOf("\n", i + 1);
          const rest = tomlText.slice(i + 1, nl === -1 ? tomlText.length : nl).replace(/\r$/, "");
          if (!/^\s*(?:#.*)?$/.test(rest)) return null;
          return tomlText.slice(openIdx + 1, i);
        }
      }
    }
    return null;
  };

  const parseInlineTable = (tomlText, depName) => {
    const body = extractInlineTableBody(tomlText, depName);
    if (body === null) return null;
    const fields = Object.create(null);
    for (const part of splitInlineEntries(body)) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) return null;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!/^[A-Za-z0-9_-]+$/.test(key)) return null;
      const str = /^"([^"]*)"$/.exec(val);
      if (str) fields[key] = str[1];
      else if (key === "git" || key === "rev") return null;
    }
    return fields;
  };

  const cargoTomlFields = parseInlineTable(cargoToml, "chirality-engine-tauri");
  const cargoTomlRev =
    cargoTomlFields &&
    cargoTomlFields.git === "https://github.com/sgttomas/chirality-engine.git" &&
    HEX_40.test(cargoTomlFields.rev ?? "")
      ? cargoTomlFields.rev
      : null;

  const parseNpmSpec = (spec) =>
    /^git\+https:\/\/github\.com\/sgttomas\/chirality-engine\.git#([0-9a-f]{40})::path:packages\/ui$/.exec(spec ?? "")?.[1] ?? null;

  const parseCargoSource = (source) => {
    const m = /^git\+https:\/\/github\.com\/sgttomas\/chirality-engine\.git\?rev=([0-9a-f]{40})#([0-9a-f]{40})$/.exec(source ?? "");
    return m && m[1] === m[2] ? m[1] : null;
  };

  let pkgJson;
  let lockJson;
  try {
    pkgJson = JSON.parse(npmPackage);
  } catch (err) {
    findings.push(`${PIN_FILES.npmPackage}: invalid JSON (${err.message})`);
    return findings;
  }
  try {
    lockJson = JSON.parse(npmLock);
  } catch (err) {
    findings.push(`${PIN_FILES.npmLock}: invalid JSON (${err.message})`);
    return findings;
  }

  const crates = lockedCrates(cargoLock);
  const lockedRev = (name) => {
    const found = crates.filter((c) => c.name === name);
    if (found.length !== 1) return { rev: null, raw: `${found.length} entries` };
    return { rev: parseCargoSource(found[0].source), raw: found[0].source ?? "<missing>" };
  };

  const ENGINE_CRATES = [
    "chirality-engine-tauri",
    "chirality-engine",
    "chirality-engine-core",
    "chirality-engine-adapters",
    "chirality-engine-anchor",
    "chirality-engine-install",
    "chirality-engine-mcp",
  ];
  const ENGINE_CRATE_SET = new Set(ENGINE_CRATES);

  for (const crate of crates) {
    if (ENGINE_CRATE_SET.has(crate.name)) continue;
    const isEngineName = typeof crate.name === "string" && crate.name.startsWith("chirality-engine");
    const isEngineSource = typeof crate.source === "string" && /sgttomas\/chirality-engine(?:\.git)?(?:[?#]|$)/i.test(crate.source);
    if (isEngineName || isEngineSource) {
      findings.push(
        `${PIN_FILES.cargoLock} (${crate.name ?? "<unnamed>"}): unexpected chirality-engine crate in lockfile (source ${crate.source ?? "<missing>"})`,
      );
    }
  }

  const entries = [
    { label: `${PIN_FILES.cargoToml} (chirality-engine-tauri)`, rev: cargoTomlRev ?? null, raw: cargoTomlRev ?? "<non-HTTPS or malformed>" },
    ...ENGINE_CRATES.map((name) => {
      const { rev, raw } = lockedRev(name);
      return { label: `${PIN_FILES.cargoLock} (${name})`, rev, raw };
    }),
    {
      label: `${PIN_FILES.npmPackage} (@chirality/engine-ui)`,
      rev: parseNpmSpec(pkgJson?.dependencies?.["@chirality/engine-ui"]),
      raw: pkgJson?.dependencies?.["@chirality/engine-ui"] ?? "<missing>",
    },
    {
      label: `${PIN_FILES.npmLock} (root @chirality/engine-ui)`,
      rev: parseNpmSpec(lockJson?.packages?.[""]?.dependencies?.["@chirality/engine-ui"]),
      raw: lockJson?.packages?.[""]?.dependencies?.["@chirality/engine-ui"] ?? "<missing>",
    },
    {
      label: `${PIN_FILES.npmLock} (resolved @chirality/engine-ui)`,
      rev: parseNpmSpec(lockJson?.packages?.["node_modules/@chirality/engine-ui"]?.resolved),
      raw: lockJson?.packages?.["node_modules/@chirality/engine-ui"]?.resolved ?? "<missing>",
    },
  ];

  for (const entry of entries) {
    if (!entry.rev || !HEX_40.test(entry.rev)) {
      findings.push(`${entry.label}: engine pin must be an exact HTTPS chirality-engine 40-char rev (got ${entry.raw})`);
    }
  }

  const validRevs = new Set(entries.map((e) => e.rev).filter(Boolean));
  if (validRevs.size > 1) {
    const detail = entries.map((e) => `${e.label}=${e.rev ?? "invalid"}`).join(", ");
    findings.push(`engine pin mismatch across manifests/lockfiles: ${detail}`);
  }

  return findings;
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
