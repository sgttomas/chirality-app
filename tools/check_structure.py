"""Check the tracked App layout and present build boundaries from a development checkout."""

from collections import Counter
import json
from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "apps/desktop"
NATIVE = DESKTOP / "src-tauri"
WORK = "MOD-05"
WEB = "MOD-06"
HOST = "MOD-07"
OUTSIDE = "outside"
STUDY_STYLE = "apps/desktop/src/study/scratchpad.css"
ROOTS = {
    WORK: "apps/desktop/work/src/",
    WEB: "apps/desktop/ (index.html and src/ only, excluding dedicated tests and test setup)",
    HOST: "apps/desktop/src-tauri/src/, apps/desktop/src-tauri/icons/, apps/desktop/licenses/",
}
DOCUMENTS = {"AGENTS.md", "CLAUDE.md", "init-prompt.md", "README.md", "LICENSE.md", "THIRD_PARTY_NOTICES.md"}
INPUTS = {"README.md", "tsconfig.json", "vite.config.ts", "package.json", "package-lock.json", "library.json", "codex.json"}
NATIVE_INPUTS = {".gitignore", "Cargo.toml", "Cargo.lock", "build.rs", "tauri.conf.json", "tauri.release.conf.json"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def dispositions(path):
    if path in DOCUMENTS or path == ".gitignore" or path.startswith((".github/", "tools/", "docs/", "execution/")):
        yield OUTSIDE
    if not path.startswith("apps/desktop/"):
        return
    name = path.removeprefix("apps/desktop/")
    if name == "index.html":
        yield WEB
    if name.startswith("work/src/") and name.endswith(".ts") and not name.endswith((".d.ts", ".test.ts")):
        yield WORK
    if name in ("work/package.json", "work/tsconfig.json") or (
            name.startswith("work/tests/") and name.endswith(".test.ts")):
        yield OUTSIDE
    if name.startswith("src/"):
        test = name.endswith((".test.ts", ".test.tsx")) or name == "src/test-setup.ts"
        yield OUTSIDE if test else WEB
    if name.startswith(("src-tauri/src/", "src-tauri/icons/", "licenses/")):
        yield HOST
    if name in INPUTS or name.startswith("scripts/"):
        yield OUTSIDE
    if name.startswith("src-tauri/"):
        sub = name.removeprefix("src-tauri/")
        if sub in NATIVE_INPUTS or sub.startswith(("capabilities/", "permissions/", "tests/")):
            yield OUTSIDE


def inventory(paths, classify=dispositions):
    result = {}
    for path in paths:
        choices = list(classify(path))
        require(len(choices) == 1, f"{path} has {len(choices)} dispositions: {choices}")
        result[path] = choices[0]
    for unit in (WEB, HOST, WORK):
        require(unit in result.values(), f"{unit} has no tracked product inputs")
    return result


def live_dependencies(text):
    section = text.split("## Product Structure\n", 1)[1].split("\n## ", 1)[0]
    edges = {}
    for row in section.splitlines():
        if not row.startswith("| MOD-"):
            continue
        fields = [value.strip() for value in row.strip("|").split("|")]
        require(len(fields) == 11, f"Unrecognized module row: {row}")
        unit, dependencies, standing = fields[0], fields[5], fields[7]
        require(unit not in edges, f"Repeated live unit {unit}")
        expected = "exists" if unit in ROOTS else "external"
        require(standing == expected, f"Update ownership for {unit} ({standing})")
        if unit in ROOTS:
            require(fields[9] == ROOTS[unit], f"Reconcile {unit} locations with the build inventory")
        providers = set() if dependencies == "none" else set(dependencies.split(", "))
        require(providers <= edges.keys(), f"{unit} depends on a missing or later unit: {providers - edges.keys()}")
        edges[unit] = providers
    require(set(edges) == {WORK, WEB, HOST, "MOD-01", "MOD-02", "MOD-03", "MOD-04"}, "Reconcile the live module set")
    for unit in ("MOD-01", "MOD-02", "MOD-03", WORK):
        require(not edges[unit], f"Unexpected dependency for {unit}")
    require(edges["MOD-04"] == {"MOD-01", "MOD-02", "MOD-03"},
            "Reconcile Engine dependencies with the supplier, Library and platform")
    return edges


def output(cwd, *command):
    return subprocess.check_output(command, cwd=cwd, text=True)


def compiler_inputs(folder, config="tsconfig.json"):
    compiler = DESKTOP / "node_modules/.bin/tsc"
    files = output(folder, compiler, "-p", config, "--listFilesOnly").splitlines()
    return {(folder / name).resolve() for name in files}


def check_units(tracked, resolved, units):
    """Compare independent file populations even when more than one build unit is live."""
    require(set(tracked.values()) <= units, f"Missing live compiler units: {sorted(set(tracked.values()) - units)}")
    for unit in units:
        sources = {name for name, owner in tracked.items() if owner == unit}
        require(sources, f"No tracked TypeScript sources in {unit}")
        missing = sources - resolved.get(unit, set())
        require(not missing, f"Missing TypeScript input in {unit}: {sorted(missing)}")
    for unit, files in resolved.items():
        require(unit in units, f"Unaccounted compiler unit: {unit}")
        foreign = {name for name in files if tracked.get(name) != unit}
        require(not foreign, f"Unexpected TypeScript input in {unit}: {sorted(foreign)}")


def check_web(owners):
    resolved = compiler_inputs(DESKTOP)
    modules = (DESKTOP / "node_modules").resolve()
    require(any(p.is_relative_to(modules / "@chirality/engine-ui") for p in resolved),
            "The TypeScript project did not resolve the Engine UI")
    sources = {}
    for path, unit in owners.items():
        if unit == WEB and path not in ("apps/desktop/index.html", STUDY_STYLE):
            require(path.endswith((".ts", ".tsx")), f"Unclassified desktop source: {path}")
            sources[path] = WEB
        if unit == OUTSIDE and (path.startswith(("apps/desktop/src/", "apps/desktop/work/tests/"))
                                or path == "apps/desktop/vite.config.ts"):
            require((ROOT / path).resolve() in resolved, f"Missing TypeScript test or configuration: {path}")
    measured = set()
    for file in resolved:
        if file.is_relative_to(modules):
            continue
        path = file.relative_to(ROOT).as_posix()
        require(path in owners, f"Untracked TypeScript input: {path}")
        if file.suffix in {".ts", ".tsx", ".js", ".mjs", ".jsx"}:
            require(file.is_relative_to(DESKTOP / "src") or file.is_relative_to(DESKTOP / "work")
                    or file == DESKTOP / "vite.config.ts",
                    f"Unexpected TypeScript input: {path}")
        require(owners[path] != HOST, f"Workspace imports a native input: {path}")
        if owners[path] == WEB:
            measured.add(path)
    check_units(sources, {WEB: measured}, {WEB})
    package = json.loads((DESKTOP / "package.json").read_text())
    require(set(package["dependencies"]) == {"react", "react-dom", "@chirality/engine-ui"},
            "Reconcile workspace runtime dependencies with the live structure")
    require(owners.get("apps/desktop/index.html") == WEB, "Missing web entry")


def check_work(owners):
    manifest = json.loads((DESKTOP / "package.json").read_text())
    expected = "node scripts/check-alternatives.mjs && tsc --noEmit -p tsconfig.json"
    require(manifest["scripts"]["typecheck"] == expected, "Include isolated alternatives in desktop typecheck")
    files = {name: WORK for name, owner in owners.items() if owner == WORK}
    resolved = compiler_inputs(DESKTOP / "work")
    measured = {p.relative_to(ROOT).as_posix() for p in resolved if not p.is_relative_to(DESKTOP / "node_modules")}
    check_units(files, {WORK: measured}, {WORK})
    require("apps/desktop/work/src/index.ts" in files, "Missing alternatives contract")
    require(any(p.startswith("apps/desktop/work/tests/") for p in owners), "Missing alternatives callers")
    subprocess.run(["node", "scripts/check-alternatives.mjs"], cwd=DESKTOP, check=True)


def check_imports(owners):
    require(owners.get(STUDY_STYLE) == WEB and owners.get("apps/desktop/src/study/main.tsx") == WEB,
            "Missing tracked study inputs")
    files = [path.removeprefix("apps/desktop/") for path, unit in owners.items() if unit == WEB]
    subprocess.run(["node", ROOT / "tools/check_web.mjs"], cwd=DESKTOP,
                   text=True, input=json.dumps(files), check=True)


def check_resources(config, overlay):
    expected = {
        "../licenses/codex/LICENSE": "licenses/codex/LICENSE",
        "../licenses/codex/NOTICE": "licenses/codex/NOTICE",
        "../node_modules/@chirality/engine-ui/LICENSE-IBM-Plex-OFL.txt": "licenses/LICENSE-IBM-Plex-OFL.txt",
    }
    for group in ("library", "codex"):
        tag = json.loads((DESKTOP / f"{group}.json").read_text())["tag"]
        location = f"{group}/{tag}/"
        expected[location] = location
    resources = config["bundle"]["resources"]
    require(resources == expected, "Check selected bundle resources, licences and destinations")
    override = overlay.get("bundle", {})
    require(isinstance(override, dict), "Unexpected release bundle override")
    if "resources" in override:
        require(override["resources"] == expected, "Check release resource overrides")
    build = overlay.get("build", {})
    require(isinstance(build, dict) and build.get("frontendDist", config["build"]["frontendDist"])
            == config["build"]["frontendDist"], "Check release frontend override")


def check_licence_inputs(root, owners, resources):
    for source, destination in resources.items():
        if not destination.startswith("licenses/"):
            continue
        relative = Path("apps/desktop") / source.removeprefix("../")
        path = root / relative
        require(path.is_file() and not path.is_symlink(), f"Missing regular licence input: {relative}")
        if source.startswith("../licenses/"):
            require(owners.get(relative.as_posix()) == HOST, f"Unowned licence input: {relative}")


def check_host(owners):
    metadata = json.loads(output(NATIVE, "cargo", "metadata", "--offline", "--locked",
                                 "--no-deps", "--format-version", "1"))
    require(len(metadata["workspace_members"]) == 1, "Reconcile the native workspace membership")
    package, = metadata["packages"]
    targets = set()
    for target in package["targets"]:
        if set(target["kind"]) & {"bin", "rlib", "lib", "cdylib", "staticlib"}:
            path = Path(target["src_path"]).relative_to(ROOT).as_posix()
            require(owners.get(path) == HOST, f"Unowned native target: {path}")
            targets.update(target["kind"])
    require({"bin", "rlib"} <= targets, "Missing native build target")
    deps = {dep["name"] for dep in package["dependencies"] if dep["kind"] is None}
    require(deps == {"chirality-engine-tauri", "tauri", "tauri-plugin-dialog",
                     "tauri-plugin-notification", "tauri-plugin-opener"},
            "Reconcile native dependencies with Engine and the platform")
    require(all("path" not in dep for dep in package["dependencies"]), "Review new local Cargo dependency")
    config = json.loads((NATIVE / "tauri.conf.json").read_text())
    require((NATIVE / config["build"]["frontendDist"]).resolve() == DESKTOP / "dist",
            "Native host must package the desktop output")
    check_resources(config, json.loads((NATIVE / "tauri.release.conf.json").read_text()))
    check_licence_inputs(ROOT, owners, config["bundle"]["resources"])
    for icon in config["bundle"]["icon"]:
        require(owners.get((NATIVE / icon).relative_to(ROOT).as_posix()) == HOST, f"Unowned icon: {icon}")


def main():
    paths = output(ROOT, "git", "ls-files", "-z").split("\0")
    owners = inventory(filter(None, paths))
    edges = live_dependencies((ROOT / "execution/PRODUCT_STRUCTURE.md").read_text())
    check_work(owners)
    check_web(owners)
    check_imports(owners)
    check_host(owners)
    require({"MOD-02", "MOD-03", "MOD-04", WORK} == edges[WEB],
            "Check Library, platform, Engine and study package use in the workspace")
    require({"MOD-01", "MOD-02", "MOD-03", "MOD-04", WEB} == edges[HOST],
            "Check supplier, Library, platform, adapter and bundled frontend inputs")
    print(f"{len(owners)} tracked paths, {len(edges)} live modules, {dict(Counter(owners.values()))}")


if __name__ == "__main__":
    try:
        main()
    except (IndexError, KeyError, ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f"Structure check failed: {error}")
