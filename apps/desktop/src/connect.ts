import { inTauri, tauriEngine, tauriHost } from "@chirality/engine-ui/tauri";
import type { Start } from "./agent";

/** Use the public native client in the app and a scripted scene in a browser. */
export async function connect(): Promise<Start> {
  if (inTauri()) return { engine: tauriEngine, host: tauriHost };
  const { buildScene, fakeHost, sceneNames } = await import("@chirality/engine-ui/fake");
  const asked = new URLSearchParams(location.search).get("scene");
  const name = sceneNames.find((n) => n === asked) ?? "home";
  return { ...(await buildScene(name)), host: fakeHost };
}
