import { defineConfig } from "vitest/config";
import desktop from "../vite.config.ts";

// Only the explicit local comparison starts a supplier against a scripted receiver.
export default defineConfig(env => {
  const config = desktop(env);
  return { ...config, test: { ...config.test, include: ["scripts/workflow-receipt.mjs"] } };
});
