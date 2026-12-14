// npm run check-bundle [-- <path to the .app>]
import { join } from "node:path";
import { desktop, development, verifyResources } from "./resources.mjs";

const app = process.argv[2] ?? join(desktop, "src-tauri/target/release/bundle/macos", `${development.productName}.app`);
try {
  if (process.argv.length > 3) throw new Error("Usage: npm run check-bundle [-- <path to the .app>]");
  console.log(`${app}: ${verifyResources(join(app, "Contents/Resources"), { assembled: true })}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
