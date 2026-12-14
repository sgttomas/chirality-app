// One engine revision for the adapter crate and the interface package, entry
// by entry: each manifest, and what each lockfile resolved; the bundle carries
// the pinned Library edition, the pinned Codex package and the fonts' licence; and the app's identity.
import { describe, expect, it } from "vitest";

import { readEnginePins, type PinFiles } from "../../../tools/engine_pins.mjs";
import cargoLock from "../src-tauri/Cargo.lock?raw";
import cargoToml from "../src-tauri/Cargo.toml?raw";
import tauriConf from "../src-tauri/tauri.conf.json?raw";
import codex from "../codex.json";
import edition from "../library.json";
import npmLock from "../package-lock.json?raw";
import npmPackage from "../package.json?raw";

const files: PinFiles = { cargoToml, cargoLock, npmPackage, npmLock };

describe("the engine pin", () => {
  it("is one revision in each manifest and each locked entry", () => {
    const { revision, crates } = readEnginePins(files);
    expect(revision).toMatch(/^[0-9a-f]{40}$/);
    expect(crates).toEqual(expect.arrayContaining([
      "chirality-engine", "chirality-engine-tauri", "chirality-engine-embedded",
    ]));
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
  it("are the pinned edition's folder, the pinned Codex package's folder and the fonts' licence", () => {
    expect(JSON.parse(tauriConf).bundle.resources).toEqual({
      [`library/${edition.tag}/`]: `library/${edition.tag}/`,
      [`codex/${codex.tag}/`]: `codex/${codex.tag}/`,
      "../licenses/codex/LICENSE": "licenses/codex/LICENSE",
      "../licenses/codex/NOTICE": "licenses/codex/NOTICE",
      "../node_modules/@chirality/engine-ui/LICENSE-IBM-Plex-OFL.txt": "licenses/LICENSE-IBM-Plex-OFL.txt",
    });
  });
});

describe("the pinned Codex", () => {
  it("is OpenAI's package of one version for Apple Silicon, staged before running, building and bundling", () => {
    expect(codex.tag).toBe(`codex-${codex.version}-${codex.target}`);
    expect(codex.archive.name).toBe(`codex-package-${codex.target}.tar.gz`);
    expect(codex.release).toBe(`https://github.com/openai/codex/releases/tag/rust-v${codex.version}`);
    const { beforeDevCommand, beforeBuildCommand, beforeBundleCommand } = JSON.parse(tauriConf).build;
    expect(beforeDevCommand).toContain("npm run codex");
    expect(beforeBuildCommand).toContain("npm run codex");
    expect(beforeBundleCommand).toContain("npm run codex");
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
