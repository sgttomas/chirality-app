"""Observe a workflow choice in a local substitute using the actual pinned client and supplier."""

import argparse
import json
import os
from pathlib import Path
import signal
import subprocess
from tempfile import TemporaryDirectory
import tomllib

from changes import clean_head
from check_structure import DESKTOP, ROOT, require
from engine_pins import read_desktop


def compile_probe(target, *, desktop=DESKTOP, probe="workflow"):
    """Compile the selected caller offline using only this desktop's locked dependencies."""
    pin = read_desktop(desktop)
    native = desktop / "src-tauri"
    binary_name = f"{probe}-probe"
    manifest = tomllib.loads((native / "Cargo.toml").read_text())
    adapter = manifest["dependencies"]["chirality-engine-tauri"]
    require(adapter["rev"] == pin["revision"], "Unexpected Engine revision")
    lock = tomllib.loads((native / "Cargo.lock").read_text())["package"]
    def versions(packages):
        return {(p["name"], p["version"], p.get("source"), p.get("checksum")) for p in packages}
    def locked(name):
        version, = [p["version"] for p in lock if p["name"] == name]
        return version
    crate = target / "probe"
    crate.mkdir()
    (crate / "Cargo.lock").write_bytes((native / "Cargo.lock").read_bytes())
    (crate / "main.rs").write_bytes((ROOT / "tools" / f"{probe}_probe.rs").read_bytes())
    (crate / "Cargo.toml").write_text(f"""
[package]
name = "{binary_name}"
version = "0.0.0"
edition = "2024"
publish = false
[workspace]
[[bin]]
name = "{binary_name}"
path = "main.rs"
[dependencies]
chirality-engine = {{ git = "{adapter["git"]}", rev = "{adapter["rev"]}" }}
tokio = {{ version = "={locked("tokio")}", features = ["full"] }}
serde_json = "={locked("serde_json")}"
[profile.dev.package.sha2]
opt-level = 3
""")
    host, = [line[6:] for line in subprocess.check_output(["rustc", "-vV"], text=True).splitlines() if line.startswith("host: ")]
    subprocess.run(["cargo", "metadata", "--format-version", "1", "--offline", "--filter-platform", host], cwd=crate,
                   check=True, stdout=subprocess.DEVNULL)
    actual = tomllib.loads((crate / "Cargo.lock").read_text())["package"]
    extras = versions(actual) - versions(lock)
    require(extras == {(binary_name, "0.0.0", None, None)}, f"Probe introduced another dependency: {extras}")
    artifacts = subprocess.check_output(["cargo", "build", "--offline", "--locked", "--message-format=json-render-diagnostics"],
                                        cwd=crate, text=True)
    binary, = [row["executable"] for row in map(json.loads, artifacts.splitlines())
               if row["reason"] == "compiler-artifact" and row.get("executable") and row["target"]["name"] == binary_name]
    return binary


def compare(env):
    command = [DESKTOP / "node_modules/.bin/vitest", "run", "--config", "scripts/receipt.config.mjs"]
    with subprocess.Popen(command, cwd=DESKTOP, env=env, start_new_session=True) as process:
        try:
            require(process.wait(timeout=210) == 0, "Local workflow receipt comparison failed")
        except (Exception, KeyboardInterrupt):
            # Include the comparison host and supplier if the test worker timed out or exited early.
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            raise


def run(inputs):
    head = clean_head(ROOT)
    codex = Path(os.environ.get("CHIRALITY_TEST_CODEX", ""))
    require(codex.is_absolute() and codex.is_file(), "Set CHIRALITY_TEST_CODEX to an approved Codex executable")
    subprocess.run(["node", "scripts/resource-check.mjs", "--staged", inputs], cwd=DESKTOP, check=True)
    with TemporaryDirectory(prefix="workflow-receipt-") as tmp:
        root = Path(tmp).resolve()
        (root / "codex-home").mkdir()
        (root / "state").mkdir()
        binary = compile_probe(root)
        env = {**os.environ, "CODEX_HOME": str(root / "codex-home"), "RECEIPT_BIN": binary,
               "RECEIPT_ROOT": str(root), "RECEIPT_INPUTS": str(inputs)}
        try:
            compare(env)
        finally:
            subprocess.run(["node", "scripts/resource-check.mjs", "--staged", inputs], cwd=DESKTOP, check=True)
        report = json.loads((root / "observations.json").read_text())
        observations = report["observations"]
        library = json.loads((DESKTOP / "library.json").read_text())["tag"]
        methods = list((inputs / "library" / library / "workflows").glob("*/WORKFLOW.md"))
        require(methods and report["methodsChecked"] == len(methods), "Incomplete Library listing")
        print(f"Verified {len(methods)} supplied names, paths, summaries and document bytes through the public client.")
        expected = [
            ("Project", "Project", "same", 1), (library, "Project", "changed", 1),
            ("Project", library, "same", 1), (library, library, "same", 1),
            (library, "Project", "deleted", 0),
        ]
        actual = [(row["first"], row["source"], row["change"], row["receipts"]) for row in observations]
        require(actual == expected, "Incomplete or wrong receipt observations")
        for row in observations:
            print(json.dumps(row))
        expected_patches = [
            {"name": name, "filePresent": name != "declined", "recordedDiff": True}
            for name in ("declined", "allowed", "stopped")
        ]
        require(report["patches"] == expected_patches, "Incomplete comparison of patches and files")
        print(json.dumps({"after_restart": report["patches"]}))
        require(report["reuse"] == ["draft outside discovery", "tried as ordinary text",
                                     "refused and used prior", "retained and used revision"],
                "Project method exercise incomplete")
        print(json.dumps({"project_method": report["reuse"]}))
    require(clean_head(ROOT) == head, "Source changed during comparison")
    print(f"Verified local workflow receipt at {head}")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--inputs", required=True, type=Path, help="Parent of the staged Library directory")
    run(cli.parse_args().inputs.resolve())
