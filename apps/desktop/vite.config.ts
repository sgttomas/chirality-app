import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { parseSync, Visitor, type Plugin } from "vite";

const desktop = new URL("./", import.meta.url);
const directory = decodeURIComponent(desktop.pathname).toLowerCase();

function checkInput(id: string) {
  // Module IDs are absolute. Vite reports original asset names relative to the desktop.
  const path = decodeURIComponent(new URL(id, desktop).pathname).toLowerCase();
  if (path.startsWith(directory + "work/")) throw Error("Working alternatives entered production: " + id);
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
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), ordinaryDesktop()],
  worker: { plugins: () => [ordinaryDesktop()] },
  publicDir: false,
  // Keep the original filename visible to the output check even for small URL assets.
  build: { assetsInlineLimit: 0 },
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
});
