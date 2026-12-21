import { buildSync } from "esbuild";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) => readFileSync(join(root, name), "utf8");
const escape = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Keep licence texts for the actual bundled dependencies, including transitive ones.
function notices(inputs) {
  const packages = new Set();
  for (const file of Object.keys(inputs)) {
    const key = file.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)\//)?.[1];
    if (key) packages.add(key);
  }
  return [
    read("LICENSE.md"),
    ...[...packages].sort().map((name) => {
      const folder = join("node_modules", name);
      const licence = readdirSync(join(root, folder)).find((file) =>
        /^licen[cs]e(\.|$)/i.test(file),
      );
      if (!licence) throw Error("Missing notice for " + name);
      const text = read(join(folder, licence));
      return name + "\n" + (name === "jszip" ? text.split("GPL version 3")[0] : text);
    }),
  ].join("\n");
}

export function renderOffline(observe) {
  const build = buildSync({
    absWorkingDir: root,
    stdin: {
      contents:
        'import {createRoot} from "react-dom/client";import {SkillDesk} from "./frontend/desk/SkillDesk";createRoot(document.getElementById("root")).render(<SkillDesk standalone/>);',
      loader: "tsx",
      resolveDir: root,
    },
    sourcemap: observe ? "external" : false,
    jsx: "automatic",
    format: "iife",
    platform: "browser",
    target: ["chrome111", "safari16.4"],
    write: false,
    metafile: true,
    bundle: true,
    minify: true,
    outdir: "virtual",
    charset: "utf8",
    legalComments: "inline",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const file = (suffix) => build.outputFiles.find((output) => output.path.endsWith(suffix)).text;
  const script = file(".js").replace(/<\/script/gi, "<\\/script");
  const hash = createHash("sha256").update(script).digest("base64");
  const policy = `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:; object-src 'none'; base-uri 'none'; form-action 'none'`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<title>Chirality · Skills</title>
<style>body{margin:0}${file(".css")}</style></head>
<body><div id="root"></div><noscript>Enable JavaScript to use Chirality offline.</noscript>
<template id="licences"><pre>${escape(notices(build.metafile.inputs))}</pre></template>
<script>${script}</script></body></html>`;
  if (html.includes(root)) throw Error("Unexpected local path in output");
  if (observe) observe(file(".js"), script, file(".js.map"));
  return html;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = join(root, "dist/Chirality.html");
  mkdirSync(join(root, "dist"), { recursive: true });
  writeFileSync(file, renderOffline());
  console.log(file);
}
