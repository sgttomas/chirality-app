import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const ordinary = "/src/main.tsx";
const experiment = "/src/study/main.tsx";
const root = decodeURIComponent(new URL("./", import.meta.url).pathname);

export default defineConfig(({ mode }) => {
  const study = mode === "study";
  return {
    plugins: [react(), {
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
        const ids = new Set(this.getModuleIds());
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === "chunk") for (const id of Object.keys(chunk.modules)) ids.add(id);
        }
        if (study) {
          for (const path of [experiment.slice(1), "work/src/index.ts"]) {
            if (!ids.has(root + path)) this.error("Missing study input: " + path);
          }
          if (ids.has(root + ordinary.slice(1))) this.error("Ordinary entry started in the study");
          return;
        }
        for (const id of ids) {
          if (id.startsWith(root + "work/")) this.error("Working alternatives entered production: " + id);
          if (id.startsWith(root + "src/study/")) this.error("Study input entered production: " + id);
        }
      },
    }],
    build: { outDir: study ? "dist-study" : "dist" },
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
