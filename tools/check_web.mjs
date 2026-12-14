import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../apps/desktop/", import.meta.url));
const fromDesktop = createRequire(join(root, "package.json"));
const { createBuilder, createIdResolver, parseSync, Visitor } = fromDesktop("vite");
const { JSDOM } = fromDesktop("jsdom");

const entry = "src/main.tsx";
const study = "src/study/";
const style = study + "scratchpad.css";
const engine = "@chirality/engine-ui";
const publicImports = new Set([
  "react", "react-dom/client", engine, engine + "/tauri",
  engine + "/tokens.css", engine + "/page.css",
]);

function checkEntry(html) {
  const document = new JSDOM(html).window.document;
  const scripts = document.querySelectorAll("script");
  const script = scripts[0];
  if (document.querySelector("base") || scripts.length !== 1 || script.type !== "module"
      || script.getAttribute("src") !== "/" + entry || script.textContent.trim()) {
    throw new Error("index.html must load the local desktop module /" + entry);
  }
}

function requests(file, text) {
  const { program, errors } = parseSync(file, text);
  if (errors.length) throw new Error(file + ": " + errors[0].message);
  const imports = [];
  function record(node) {
    if (!node) return;
    if (node.type !== "Literal" || typeof node.value !== "string") {
      throw new Error(file + ": cannot identify computed module input");
    }
    imports.push(node.value);
  }
  const visit = new Visitor({
    ImportDeclaration: node => record(node.source),
    ImportExpression: node => record(node.source),
    ExportNamedDeclaration: node => record(node.source),
    ExportAllDeclaration: node => record(node.source),
    TSImportType: node => record(node.source),
    TSExternalModuleReference: node => record(node.expression),
    NewExpression(node) {
      const base = node.arguments[1];
      if (node.callee.name === "URL" && base?.type === "MemberExpression" && base.object.type === "MetaProperty") {
        record(node.arguments[0]);
      }
    },
    CallExpression(node) {
      if (node.callee.type === "Identifier" && node.callee.name === "require") {
        throw new Error(file + ": unexpected CommonJS dependency");
      }
      if (node.callee.type === "MemberExpression" && node.callee.object.type === "MetaProperty") {
        throw new Error(file + ": review generated module inputs");
      }
    },
  });
  visit.visit(program);
  return imports;
}

async function check(files) {
  checkEntry(readFileSync(join(root, "index.html"), "utf8"));
  if (!files.has(entry)) throw new Error("Missing desktop entry " + entry);
  const builder = await createBuilder({ root, logLevel: "silent", envFile: false });
  const client = builder.environments.client;
  const resolveId = createIdResolver(client.config);
  for (const file of files) {
    if (file === "index.html") continue;
    const importer = join(root, file);
    if (file === style) {
      if (/@import\b|url\s*\(/i.test(readFileSync(importer, "utf8"))) throw new Error("Unexpected study CSS input");
      continue;
    }
    for (const specifier of requests(file, readFileSync(importer, "utf8"))) {
      const fail = () => { throw new Error(file + ": outside the workspace boundary: " + specifier); };
      const local = specifier.startsWith("./") || specifier.startsWith("../") || specifier.startsWith("/");
      const scripted = file === "src/connect.ts" && specifier === engine + "/fake";
      if (!local && !publicImports.has(specifier) && !scripted) fail();
      const resolved = await resolveId(client, specifier, importer);
      if (!resolved) fail();
      const actual = realpathSync(resolved);
      if (local) {
        const target = relative(root, actual);
        if (file.startsWith(study) && target === "work/src/index.ts") continue;
        if (!files.has(target) || (target.startsWith(study) && !file.startsWith(study))) fail();
      } else if (actual !== realpathSync(fromDesktop.resolve(specifier))) {
        fail();
      }
    }
  }
}

try {
  const files = new Set(JSON.parse(readFileSync(0, "utf8")));
  await check(files);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
