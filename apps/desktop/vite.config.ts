import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { parseSync, Visitor, type Plugin } from "vite";

const desktop = new URL("./", import.meta.url);
const root = decodeURIComponent(desktop.pathname);
const directory = root.toLowerCase();
const ordinary = "/src/main.tsx";
const experiment = "/src/study/main.tsx";

function checkInput(id: string) {
  // Module IDs are absolute. Vite reports original asset names relative to the desktop.
  const path = decodeURIComponent(new URL(id, desktop).pathname).toLowerCase();
  if (path.startsWith(directory + "work/")) throw Error("Working alternatives entered production: " + id);
  if (path.startsWith(directory + "src/study/")) throw Error("Study input entered production: " + id);
}

function ordinaryDesktop(): Plugin {
  return {
    name: "ordinary-desktop",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      // An explicitly inlined URL can leave no asset in the bundle inventory.
      if (!id.toLowerCase().startsWith(directory + "src/") || !code.includes("import.meta")) return;
      const { program } = parseSync(id, code);
      new Visitor({
        NewExpression(node) {
          const [value, base] = node.arguments;
          if (node.callee.type !== "Identifier" || node.callee.name !== "URL"
              || base?.type !== "MemberExpression" || base.object.type !== "MetaProperty") return;
          if (value?.type !== "Literal" || typeof value.value !== "string") throw Error("Unresolved desktop asset URL");
          const url = value.value.startsWith("/") ? new URL(value.value.slice(1), desktop)
            : new URL(value.value, new URL(id, desktop));
          checkInput(url.href);
        },
      }).visit(program);
    },
    generateBundle(_, bundle) {
      for (const id of this.getModuleIds()) checkInput(id);
      for (const file of Object.values(bundle)) {
        const inputs = file.type === "chunk" ? Object.keys(file.modules) : file.originalFileNames;
        inputs.forEach(checkInput);
        if (file.type === "asset" && file.fileName.endsWith(".css")) {
          const css = typeof file.source === "string" ? file.source : new TextDecoder().decode(file.source);
          if (css.includes(".scratchpad")) this.error("Study input entered production: " + file.fileName);
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const study = mode === "study";
  return {
    plugins: [react(), !study && ordinaryDesktop(), {
      name: "desktop-entry",
      transformIndexHtml: {
        order: "pre",
        handler(html) {
          if (!html.includes(ordinary)) throw Error("Missing ordinary desktop entry");
          return study ? html.replace(ordinary, experiment) : html;
        },
      },
      configResolved(config) {
        if (study && config.build.outDir !== "dist-study") throw Error("Use a separate study output");
      },
      generateBundle(_, bundle) {
        if (!study) return;
        const ids = new Set(this.getModuleIds());
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === "chunk") for (const id of Object.keys(chunk.modules)) ids.add(id);
        }
        for (const path of [experiment.slice(1), "work/src/index.ts"]) {
          if (!ids.has(root + path)) this.error("Missing study input: " + path);
        }
        if (ids.has(root + ordinary.slice(1))) this.error("Ordinary entry started in the study");
      },
    }],
    worker: { plugins: () => study ? [] : [ordinaryDesktop()] },
    build: { outDir: study ? "dist-study" : "dist", assetsInlineLimit: 0 },
    publicDir: false,
    clearScreen: false,
    // src-tauri holds the staged Library and Cargo's output, none of it the interface's source.
    server: { host: "127.0.0.1", port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["src/test-setup.ts"],
      // The engine's interface parts come as TypeScript source.
      server: { deps: { inline: [/@chirality\/engine-ui/] } },
    },
  };
});
