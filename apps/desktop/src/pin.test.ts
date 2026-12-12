// One engine revision for every engine crate and the interface package, entry
// by entry: each manifest, and what each lockfile resolved; the bundle carries
// the pinned Library edition and the fonts' licence (no bundled Codex); the
// Tauri capability grants the generated engine ACL; and the app's identity.
import { describe, expect, it } from "vitest";

import { engineCommands, enginePrefix } from "@chirality/engine-ui";

import cargoLock from "../src-tauri/Cargo.lock?raw";
import cargoToml from "../src-tauri/Cargo.toml?raw";
import defaultCapability from "../src-tauri/capabilities/default.json?raw";
import enginePermissions from "../src-tauri/permissions/engine.toml?raw";
import tauriConf from "../src-tauri/tauri.conf.json?raw";
import edition from "../library.json";
import npmLock from "../package-lock.json?raw";
import npmPackage from "../package.json?raw";

const ENGINE_CRATES = [
  "chirality-engine-tauri",
  "chirality-engine",
  "chirality-engine-core",
  "chirality-engine-adapters",
  "chirality-engine-anchor",
  "chirality-engine-install",
  "chirality-engine-mcp",
] as const;

/** Each `[[package]]` of a Cargo.lock: its name and source. */
function lockedCrates(lock: string) {
  return lock
    .split("[[package]]")
    .slice(1)
    .map((block) => ({ name: /^name = "([^"]+)"/m.exec(block)?.[1], source: /^source = "([^"]+)"/m.exec(block)?.[1] }));
}

/** The revision each entry names, or what it names instead. */
function pins(files: { cargoToml: string; cargoLock: string; npmPackage: string; npmLock: string }): Record<string, string | undefined> {
  const rev = /^chirality-engine-tauri = \{ git = "https:\/\/github\.com\/sgttomas\/chirality-engine\.git", rev = "([0-9a-f]{40})" \}$/m.exec(files.cargoToml)?.[1];
  const npm = (spec: string | undefined) => /^git\+https:\/\/github\.com\/sgttomas\/chirality-engine\.git#([0-9a-f]{40})::path:packages\/ui$/.exec(spec ?? "")?.[1] ?? spec;
  const cargo = (source: string | undefined) => {
    const m = /^git\+https:\/\/github\.com\/sgttomas\/chirality-engine\.git\?rev=([0-9a-f]{40})#([0-9a-f]{40})$/.exec(source ?? "");
    return m && m[1] === m[2] ? m[1] : source;
  };
  const lock = JSON.parse(files.npmLock);
  const crates = lockedCrates(files.cargoLock);
  const locked = (name: string) => {
    const found = crates.filter((c) => c.name === name);
    return found.length === 1 ? cargo(found[0].source) : `${found.length} entries`;
  };
  return {
    "Cargo.toml": rev,
    ...Object.fromEntries(ENGINE_CRATES.map((name) => [`Cargo.lock ${name}`, locked(name)])),
    "package.json": npm(JSON.parse(files.npmPackage).dependencies["@chirality/engine-ui"]),
    "package-lock.json root": npm(lock.packages[""].dependencies["@chirality/engine-ui"]),
    "package-lock.json resolved": npm(lock.packages["node_modules/@chirality/engine-ui"]?.resolved),
  };
}

const files = { cargoToml, cargoLock, npmPackage, npmLock };

describe("the engine pin", () => {
  it("is one revision in each manifest and each locked entry, without the retired embedded crate", () => {
    const found = pins(files);
    const rev = found["Cargo.toml"];
    expect(rev).toMatch(/^[0-9a-f]{40}$/);
    expect(found).toEqual(Object.fromEntries(Object.keys(found).map((k) => [k, rev])));
    expect(lockedCrates(cargoLock).some((c) => c.name === "chirality-engine-embedded")).toBe(false);
  });

  it("notices drift in any one entry", () => {
    const rev = pins(files)["Cargo.toml"]!;
    const other = "f".repeat(40);
    const lock = JSON.parse(npmLock);
    lock.packages["node_modules/@chirality/engine-ui"].resolved = lock.packages["node_modules/@chirality/engine-ui"].resolved.replace(rev, other);
    expect(pins({ ...files, npmLock: JSON.stringify(lock) })["package-lock.json resolved"]).toBe(other);
    const engineBlock = cargoLock.indexOf('name = "chirality-engine"\n');
    const drifted = cargoLock.slice(0, engineBlock) + cargoLock.slice(engineBlock).replace(`rev=${rev}#${rev}`, `rev=${other}#${other}`);
    expect(pins({ ...files, cargoLock: drifted })["Cargo.lock chirality-engine"]).toBe(other);
    expect(pins({ ...files, cargoLock: drifted })["Cargo.lock chirality-engine-tauri"]).toBe(rev);
    expect(pins({ ...files, cargoLock: cargoLock.replace(`rev=${rev}#${rev}`, `rev=${rev}#${other}`) })["Cargo.lock chirality-engine"]).not.toBe(rev);
  });
});

describe("the bundle's resources", () => {
  it("are the pinned edition's folder and the fonts' licence only, with Library staged before running, building and bundling", () => {
    const conf = JSON.parse(tauriConf);
    expect(conf.bundle.resources).toEqual({
      [`library/${edition.tag}/`]: `library/${edition.tag}/`,
      "../node_modules/@chirality/engine-ui/LICENSE-IBM-Plex-OFL.txt": "licenses/LICENSE-IBM-Plex-OFL.txt",
    });
    const { beforeDevCommand, beforeBuildCommand, beforeBundleCommand } = conf.build;
    expect(beforeDevCommand).toContain("npm run library");
    expect(beforeBuildCommand).toContain("npm run library");
    expect(beforeBundleCommand).toContain("npm run library");
    expect(beforeDevCommand).not.toContain("codex");
    expect(beforeBuildCommand).not.toContain("codex");
    expect(beforeBundleCommand).not.toContain("codex");
  });
});

describe("the engine ACL", () => {
  it("defines allow-engine matching the pinned engine commands and grants it in default capabilities", () => {
    expect(enginePermissions).toContain('identifier = "allow-engine"');
    const allowed = [...enginePermissions.matchAll(/^\s*"(engine:[^"]+)",$/gm)].map((m) => m[1]);
    expect(allowed).toEqual(engineCommands.map((cmd) => `${enginePrefix}${cmd}`));
    const cap = JSON.parse(defaultCapability);
    expect(cap.permissions).toContain("allow-engine");
  });
});

describe("the app's identity", () => {
  it("is a development build, apart from the installed Chirality, at one version", () => {
    const conf = JSON.parse(tauriConf);
    expect(conf.identifier).toBe("com.chirality.app.dev");
    expect(conf.productName).toBe("Chirality Dev");
    const versions = [conf.version, JSON.parse(npmPackage).version, /^version = "([^"]+)"$/m.exec(cargoToml)?.[1]];
    expect(versions).toEqual(["4.0.0-dev", "4.0.0-dev", "4.0.0-dev"]);
  });
});
