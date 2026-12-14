import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const reader = join(dirname(fileURLToPath(import.meta.url)), "engine_pins.py");

export function readEnginePins(files) {
  // A regular descriptor avoids a stalled synchronous pipe on large lockfiles on macOS.
  const folder = mkdtempSync(join(tmpdir(), "app-pins-"));
  try {
    const file = join(folder, "inputs");
    writeFileSync(file, JSON.stringify(files), { mode: 0o600 });
    const input = openSync(file, "r");
    try {
      const result = spawnSync("python3", ["-I", "-B", reader, "--stdin"], {
        encoding: "utf8", stdio: [input, "pipe", "pipe"],
      });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error(result.stderr.trim() || "Engine pin check failed");
      return JSON.parse(result.stdout);
    } finally {
      closeSync(input);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
