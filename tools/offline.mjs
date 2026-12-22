import { buildSync } from "esbuild";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) => readFileSync(join(root, name), "utf8");
const escape = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// JSZip's browser entry embeds several libraries in one file. A bundler
// input list cannot tell us which notices belong to that file. Include
// the complete locked runtime tree, including packages nested by npm.
function notices(inputs) {
  const lock = JSON.parse(read("package-lock.json")).packages;
  const runtime = Object.keys(lock).filter((folder) => folder && !lock[folder].dev);
  for (const file of Object.keys(inputs)) {
    if (file.startsWith("node_modules/") && !runtime.some((pkg) => file.startsWith(pkg + "/")))
      throw Error("Unaccounted browser dependency " + file);
  }
  return [
    read("LICENSE.md"),
    ...runtime.sort().map((folder) => {
      const { name, version } = JSON.parse(read(join(folder, "package.json")));
      if (version !== lock[folder].version || !folder.endsWith("node_modules/" + name))
        throw Error("Unexpected installed package " + folder);
      const file = readdirSync(join(root, folder)).find((file) => /^licen[cs]e(\.|$)/i.test(file));
      let text = file ? read(join(folder, file)) : "";
      if (name === "isarray") {
        text = (read(join(folder, "README.md")).split("## License")[1] ?? "")
          .replaceAll("&lt;", "<")
          .replaceAll("&gt;", ">");
      }
      if (name === "jszip") text = text.split("GPL version 3")[0];
      if (!text.trim()) throw Error("Missing notice for " + name);
      if (name === "pako") {
        // The additional zlib acknowledgement is in the source header.
        const code = read(join(folder, "lib/zlib/deflate.js"));
        const zlib = code.match(/^\/\/ \(C\) 1995-[^]*?^\/\/ 3\. This notice[^\n]+/m);
        if (!zlib) throw Error("Missing zlib notice");
        text += "\n" + zlib[0];
      }
      return name + " " + version + "\n" + text;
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
  const policy = `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:; font-src data:; object-src 'none'; base-uri 'none'; form-action 'none'`;
  const icon = Buffer.from(read("frontend/artwork/chirality.svg")).toString("base64");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<link id="chirality-icon" rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${icon}">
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
