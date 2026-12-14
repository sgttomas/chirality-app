// Regression tests for .github/scripts/safety-scan.mjs engine pin checks.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { checkEnginePins } from "../../../.github/scripts/safety-scan.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const PIN_FILES = [
  "apps/desktop/src-tauri/Cargo.toml",
  "apps/desktop/src-tauri/Cargo.lock",
  "apps/desktop/package.json",
  "apps/desktop/package-lock.json",
];

function withTempPinCopy(mutate) {
  const dir = mkdtempSync(join(tmpdir(), "chirality-safety-scan-test-"));
  try {
    for (const rel of PIN_FILES) {
      cpSync(join(repoRoot, rel), join(dir, rel));
    }
    if (mutate) mutate(dir);
    return checkEnginePins(dir, new Set(PIN_FILES));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("safety-scan checkEnginePins", () => {
  it("passes on the repository's current pin files", () => {
    expect(withTempPinCopy()).toEqual([]);
  });

  it("rejects a stale retired chirality-engine-embedded crate appended to Cargo.lock", () => {
    const staleRev = "3c044f2bf11b642311bef577eda82c4abae3b5a7";
    const findings = withTempPinCopy((dir) => {
      const lockPath = join(dir, "apps/desktop/src-tauri/Cargo.lock");
      const current = readFileSync(lockPath, "utf8");
      const staleBlock = `\n[[package]]\nname = "chirality-engine-embedded"\nversion = "0.1.0"\nsource = "git+https://github.com/sgttomas/chirality-engine.git?rev=${staleRev}#${staleRev}"\n`;
      writeFileSync(lockPath, current + staleBlock);
    });
    expect(findings.some((f) => f.includes("chirality-engine-embedded") && f.includes("unexpected chirality-engine crate"))).toBe(true);
  });

  it("rejects any unexpected crate sourced from sgttomas/chirality-engine regardless of name", () => {
    const findings = withTempPinCopy((dir) => {
      const lockPath = join(dir, "apps/desktop/src-tauri/Cargo.lock");
      const current = readFileSync(lockPath, "utf8");
      const rogueBlock = `\n[[package]]\nname = "rogue-engine-helper"\nversion = "0.1.0"\nsource = "git+https://github.com/sgttomas/chirality-engine.git?rev=${"a".repeat(40)}#${"a".repeat(40)}"\n`;
      writeFileSync(lockPath, current + rogueBlock);
    });
    expect(findings.some((f) => f.includes("rogue-engine-helper") && f.includes("unexpected chirality-engine crate"))).toBe(true);
  });
});
