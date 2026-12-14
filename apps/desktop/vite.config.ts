import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react(), {
    name: "ordinary-desktop",
    apply: "build",
    generateBundle(_, bundle) {
      const root = new URL("./work/", import.meta.url);
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") continue;
        for (const id of Object.keys(chunk.modules)) {
          if (id.startsWith(decodeURIComponent(root.pathname))) {
            this.error("Working alternatives entered production: " + chunk.fileName);
          }
        }
      }
    },
  }],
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
