"""Compare the installed Engine with the Git object resolved by the locked desktop build."""

from __future__ import annotations

import argparse
from base64 import b64encode
import gzip
from hashlib import sha256, sha512
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
from tempfile import TemporaryDirectory

from engine_commands import check_commands
from engine_pins import REPOSITORY, UI, expect, read_desktop


APP = Path(__file__).resolve().parents[1] / "apps/desktop"


def output(directory, *args, env=None):
    return subprocess.check_output(args, cwd=directory, text=True, env=env).strip()


def cargo_checkout(app, identity):
    host = next(line[6:] for line in output(app, "rustc", "-vV").splitlines() if line.startswith("host: "))
    data = json.loads(output(app / "src-tauri", "cargo", "metadata", "--offline", "--locked",
                             "--filter-platform", host, "--format-version", "1"))
    revision = identity["revision"]
    expected = f"git+{REPOSITORY}?rev={revision}#{revision}"
    locations = {}
    for package in data["packages"]:
        name = package["name"]
        if name not in identity["crates"] and package["source"] != expected:
            continue
        expect(name not in locations and package["source"] == expected, f"Unexpected Cargo resolution for {name}")
        manifest = Path(package["manifest_path"])
        expect(manifest.is_file() and not manifest.is_symlink(), f"Missing Cargo manifest for {name}")
        checkout = Path(output(manifest.parent, "git", "rev-parse", "--show-toplevel"))
        expect(output(checkout, "git", "rev-parse", "HEAD") == revision, f"Wrong Cargo checkout for {name}")
        locations[name] = checkout
    expect(set(locations) == set(identity["crates"]) and len(set(locations.values())) == 1,
           "The resolved native Engine population differs from the lock")
    return next(iter(locations.values()))


def export_engine(checkout, revision, directory):
    tree = subprocess.check_output(["git", "archive", revision, "crates", "packages/ui", "Cargo.toml", "Cargo.lock"],
                                   cwd=checkout)
    with tarfile.open(fileobj=io.BytesIO(tree)) as archive:
        archive.extractall(directory, filter="data")


def files(folder: Path, *, skip_dependencies=False):
    result = {}
    for entry in folder.rglob("*"):
        name = entry.relative_to(folder)
        if skip_dependencies and name.parts[0] == "node_modules":
            continue
        expect(not entry.is_symlink(), f"Unexpected link in {name}")
        if not entry.is_dir():
            expect(entry.is_file(), f"Unexpected input {name}")
            result[name.as_posix()] = entry.read_bytes()
    return result


def compare(expected, actual, label):
    missing = expected.keys() - actual.keys()
    extra = actual.keys() - expected.keys()
    changed = {name for name in expected.keys() & actual.keys() if expected[name] != actual[name]}
    expect(not (missing | extra | changed),
           f"{label}: missing {sorted(missing)}, extra {sorted(extra)}, changed {sorted(changed)}")


def ui_sources(folder):
    manifest = json.loads((folder / "package.json").read_text())
    expect(manifest["name"] == UI and set(manifest["files"]) == {
        "src", "!src/**/*.test.ts", "!src/**/*.test.tsx", "!src/**/*.test-helpers.ts",
        "!src/testing/overlap-data", "!src/test-setup.ts", "LICENSE", "LICENSE-IBM-Plex-OFL.txt",
    }, "Reconcile the UI package selection with Git")
    result = {name: data for name, data in files(folder).items()
              if (name.startswith("src/") and not name.startswith("src/testing/overlap-data/")
                  and not name.endswith((".test.ts", ".test.tsx", ".test-helpers.ts"))
                  and name != "src/test-setup.ts") or name in {"package.json", "LICENSE", "LICENSE-IBM-Plex-OFL.txt"}}
    for path in manifest["exports"].values():
        expect(path.removeprefix("./") in result, f"Missing public UI export {path}")
    return result


def unpack(tar):
    found = {}
    with tarfile.open(fileobj=io.BytesIO(tar), mode="r:") as archive:
        for entry in archive:
            expect(entry.isfile() and entry.name.startswith("package/"), f"Unexpected package member {entry.name}")
            name = entry.name.removeprefix("package/")
            expect(name not in found, f"Repeated package member {name}")
            found[name] = archive.extractfile(entry).read()
    return found


def pack(folder, destination, expected, integrity, node=None):
    env = {**os.environ, "npm_config_offline": "true"}
    if node:
        expect(node.name == "node" and node.is_file(), "Specify a Node executable ending in /node")
        env["PATH"] = str(node.absolute().parent) + os.pathsep + env["PATH"]

    def run(*args):
        return output(folder, *args, env=env)

    toolchain = json.loads(run("node", "-p", "JSON.stringify([process.versions.node, process.versions.zlib])"))
    npm = run("npm", "--version")
    report, = json.loads(run("npm", "pack", "--json", "--offline", "--ignore-scripts",
                             "--pack-destination", destination))
    filename = destination / report["filename"]
    expect(filename.parent == destination and filename.is_file(), "No packed UI tarball")
    content = filename.read_bytes()
    filename.unlink()
    digest = "sha512-" + b64encode(sha512(content).digest()).decode()
    expect(report["integrity"] == digest, "npm's digest differs from the packed bytes")
    tar = gzip.decompress(content)
    compare(expected, unpack(tar), "Packed UI")
    return {"node": toolchain[0], "zlib": toolchain[1], "npm": npm, "bytes": len(content),
            "integrity": digest, "matches_lock": digest == integrity, "tar_sha256": sha256(tar).hexdigest()}


def generate_bindings(engine, ui):
    folder = engine / "generated"
    env = {**os.environ, "TS_RS_EXPORT_DIR": str(folder), "CODEX_HOME": str(engine / "home")}
    subprocess.run(["cargo", "test", "--offline", "--locked", "-p", "chirality-engine-core", "--lib", "export_bindings"],
                   cwd=engine, env=env, check=True, stdout=sys.stderr)
    metadata = folder / "operations.json"
    metadata.rename(engine / "packages/ui/src/engine/bindings/operations.json")
    generated = files(folder)
    expect(generated and all(name.endswith(".ts") for name in generated), "No usable Rust exports")
    compare(generated, files(ui / "src/engine/bindings"), "Generated bindings")
    native = files(engine / "crates/tauri")
    subprocess.run(["node", "scripts/bindings-index.mjs"], cwd=engine / "packages/ui", env=env, check=True)
    for index in ("src/engine/types.ts", "src/engine/commands.ts"):
        compare({index: (engine / "packages/ui" / index).read_bytes()}, {index: (ui / index).read_bytes()}, "Binding index")
    for name in ("src/commands.rs", "permissions/engine.toml"):
        relative = "crates/tauri/" + name
        expect((engine / relative).read_bytes() == native[name], f"Regenerated {relative} differs")
    return len(generated)


def verify(app, also_pack_with=None):
    app = app.resolve(strict=True)
    identity = read_desktop(app)
    checkout = cargo_checkout(app, identity)
    ui = app / "node_modules" / UI
    expect(ui.is_dir() and ui.resolve() == ui, "Expected a local installed UI directory")
    lock = json.loads((app / "package-lock.json").read_text())
    integrity = lock["packages"][f"node_modules/{UI}"]["integrity"]
    with TemporaryDirectory(prefix="app-engine-") as temp:
        root = Path(temp)
        export_engine(checkout, identity["revision"], root)
        compare(files(root / "crates"), files(checkout / "crates"), "Installed native crates")
        for name in ("Cargo.toml", "Cargo.lock"):
            expect((root / name).read_bytes() == (checkout / name).read_bytes(), f"Engine workspace changed: {name}")
        expected = ui_sources(root / "packages/ui")
        compare(expected, files(ui, skip_dependencies=True), "Installed UI")
        commands = check_commands(root, ui)
        expect((app / "src-tauri/permissions/engine.toml").read_bytes()
               == (root / "crates/tauri/permissions/engine.toml").read_bytes(), "Engine permissions differ")
        packages = [pack(root / "packages/ui", root, expected, integrity)]
        if also_pack_with:
            packages.append(pack(root / "packages/ui", root, expected, integrity, also_pack_with))
        bindings = generate_bindings(root, ui)
    return {**identity, "shipped_ui_files": len(expected), "commands": commands, "bindings": bindings,
            "locked_integrity": integrity, "archives": packages,
            "reproduced": any(item["matches_lock"] for item in packages)
            and len({item["tar_sha256"] for item in packages}) == 1}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--also-pack-with", type=Path, help="repeat packing with this installed Node executable")
    args = cli.parse_args()
    try:
        result = verify(APP, args.also_pack_with)
        print(json.dumps(result, indent=2))
        if not result["reproduced"]:
            sys.exit("Engine package digest or unpacked tar differs. Examine the reported tools and bytes.")
    except (AttributeError, KeyError, OSError, StopIteration, ValueError, TypeError, tarfile.TarError,
            subprocess.CalledProcessError) as error:
        sys.exit(f"Engine verification failed: {error}")
