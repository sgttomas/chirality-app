import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktop = fileURLToPath(new URL("../", import.meta.url));
const compiler = join(desktop, "node_modules/.bin/tsc");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));

export function compileIsolated(source = join(desktop, "work")) {
  const manifest = read(join(source, "package.json"));
  assert.deepEqual(manifest, {
    name: "@chirality/alternatives", version: "0.0.0", private: true, type: "module",
    exports: { ".": "./src/index.ts" },
  }, "The working copy package must stay private with one entry and no dependencies");
  const config = read(join(source, "tsconfig.json"));
  assert.deepEqual(Object.keys(config).sort(), ["compilerOptions", "include"]);
  assert.deepEqual(config.include, ["src"]);
  assert.ok(!config.compilerOptions.noCheck, "Type checking must remain enabled");
  const { strict, noEmit, types, lib } = config.compilerOptions;
  assert.deepEqual({ strict, noEmit, types, lib }, { strict: true, noEmit: true, types: [], lib: ["ES2023"] });

  const folder = realpathSync(mkdtempSync(join(tmpdir(), "app-alternatives-")));
  try {
    const product = join(source, "src");
    assert.ok(lstatSync(product).isDirectory(), "Expected an alternatives source directory");
    const inputs = new Set();
    for (const file of readdirSync(product, { recursive: true })) {
      const src = join(product, file);
      if (lstatSync(src).isDirectory()) continue;
      assert.ok(lstatSync(src).isFile() && file.endsWith(".ts") && !file.endsWith(".d.ts"),
        "Unexpected alternatives input " + file);
      inputs.add(join("src", file));
    }
    assert.ok(inputs.has("src/index.ts"), "Missing public alternatives entry");
    for (const file of ["tsconfig.json", "package.json", ...inputs]) {
      const destination = join(folder, file);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(join(source, file), destination);
    }
    const result = spawnSync(compiler, ["--pretty", "false", "-p", ".", "--listFiles"],
      { cwd: folder, encoding: "utf8" });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(result.stderr || result.stdout.split("\n").slice(0, 5).join("\n"));
    const resolved = new Set();
    for (const name of result.stdout.trim().split(/\r?\n/)) {
      const file = realpathSync(resolve(folder, name));
      const library = relative(realpathSync(join(desktop, "node_modules")), file);
      if (/^(?:@typescript\/typescript-[\w-]+|typescript)\/lib\/lib\.(?:es[\w.]+|decorators(?:\.legacy)?)\.d\.ts$/.test(library)) {
        continue;
      }
      resolved.add(relative(folder, file));
    }
    assert.deepEqual(resolved, inputs, "The compiler must see only the package's own sources and ECMAScript types");
    return [...resolved].sort();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log("Isolated alternatives sources", ...compileIsolated());
}
