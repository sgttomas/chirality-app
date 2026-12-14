// The build and pre-install scan share one revision check. Compare its result with the selected public family.
import { describe, expect, it } from "vitest";

import { readEnginePins, type PinFiles } from "../../../tools/engine_pins.mjs";
import cargoLock from "../src-tauri/Cargo.lock?raw";
import cargoToml from "../src-tauri/Cargo.toml?raw";
import tauriConf from "../src-tauri/tauri.conf.json?raw";
import { engineCommands, enginePrefix } from "@chirality/engine-ui";
import defaultCapability from "../src-tauri/capabilities/default.json?raw";
import enginePermissions from "../src-tauri/permissions/engine.toml?raw";
import edition from "../library.json";
import npmLock from "../package-lock.json?raw";
import npmPackage from "../package.json?raw";

const files: PinFiles = { cargoToml, cargoLock, npmPackage, npmLock };

describe("the engine pin", () => {
  it("is one revision in each manifest and each locked entry", () => {
    const { revision, crates } = readEnginePins(files);
    expect(revision).toMatch(/^[0-9a-f]{40}$/);
    expect(crates).toEqual([
      "chirality-engine", "chirality-engine-adapters", "chirality-engine-anchor", "chirality-engine-core",
      "chirality-engine-install", "chirality-engine-mcp", "chirality-engine-tauri",
    ]);
  });

  it("notices drift in any one entry", { timeout: 20_000 }, () => {
    const { revision } = readEnginePins(files);
    const other = (revision.startsWith("f") ? "a" : "f").repeat(40);
    const reject = (change: Partial<PinFiles>, reason: RegExp) =>
      expect(() => readEnginePins({ ...files, ...change })).toThrow(reason);

    reject({ cargoToml: cargoToml.replace(revision, other) }, /Cargo.toml/);
    reject({ npmPackage: npmPackage.replace(revision, other) }, /package.json/);
    const lock = JSON.parse(npmLock);
    const installed = lock.packages["node_modules/@chirality/engine-ui"];
    installed.resolved = installed.resolved.replace(revision, other);
    reject({ npmLock: JSON.stringify(lock) }, /package-lock.json resolved/);
    installed.resolved = revision;
    reject({ npmLock: JSON.stringify(lock) }, /package-lock.json resolved/);
    reject({ npmLock: npmLock.replace(revision, other) }, /package-lock.json root/);

    const source = `rev=${revision}#${revision}`;
    reject({ cargoLock: cargoLock.replace(source, `rev=${revision}#${other}`) }, /Cargo.lock/);
    const start = cargoLock.indexOf('name = "chirality-engine"\n');
    const drift = cargoLock.slice(0, start) + cargoLock.slice(start).replace(source, `rev=${other}#${other}`);
    reject({ cargoLock: drift }, /Cargo.lock: chirality-engine /);
  });

  it("reads later declarations and unnamed members of the Engine repository", () => {
    const { revision } = readEnginePins(files);
    const extra = '\n[dev-dependencies]\nnew-client = { git = "https://github.com/sgttomas/chirality-engine.git", rev = "';
    expect(() => readEnginePins({ ...files, cargoToml: cargoToml + extra + revision.slice(1) + '" }' }))
      .toThrow(/dev-dependencies.new-client/);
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
