// @vitest-environment node
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { compileIsolated } from "./check-alternatives.mjs";

it("builds the actual working copy package without parent types", () => {
  expect(compileIsolated()).toContain("src/index.ts");
});

it("rejects a compiler configuration that skips type checking", () => {
  const root = mkdtempSync(join(tmpdir(), "work-check-"));
  try {
    cpSync(fileURLToPath(new URL("../work", import.meta.url)), root, { recursive: true });
    const path = join(root, "tsconfig.json");
    const config = JSON.parse(readFileSync(path, "utf8"));
    config.compilerOptions.noCheck = true;
    writeFileSync(path, JSON.stringify(config));
    expect(() => compileIsolated(root)).toThrow(/Type checking must remain enabled/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it.each([
  ['import "../../src/App";', /Cannot find module|side-effect/i],
  ['import "react";', /Cannot find module|side-effect/i],
  ['import "node:fs";', /Cannot find module|side-effect/i],
  ['document.body.textContent = "edit";', /document/],
  ['void fetch("/write");', /fetch/],
  ['process.stdout.write("text");', /process/],
  ['export const broken: number = "wrong";', /assignable/],
])("rejects %s in the independent compile", (change, error) => {
  const root = mkdtempSync(join(tmpdir(), "work-check-"));
  try {
    cpSync(fileURLToPath(new URL("../work", import.meta.url)), root, { recursive: true });
    appendFileSync(join(root, "src/index.ts"), "\n" + change + "\n");
    expect(() => compileIsolated(root)).toThrow(error);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
