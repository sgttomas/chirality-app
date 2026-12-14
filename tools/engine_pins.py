"""Read the Engine source identities before dependency installation."""

from collections import Counter
import json
from pathlib import Path
import re
import sys
import tomllib


REPOSITORY = "https://github.com/sgttomas/chirality-engine.git"
UI = "@chirality/engine-ui"
ADAPTER = "chirality-engine-tauri"
REQUIRED = {ADAPTER, "chirality-engine", "chirality-engine-embedded"}
FILES = {
    "cargoToml": "src-tauri/Cargo.toml", "cargoLock": "src-tauri/Cargo.lock",
    "npmPackage": "package.json", "npmLock": "package-lock.json",
}


def expect(condition, message):
    if not condition:
        raise ValueError(message)


def unique(pairs):
    result = {}
    for key, value in pairs:
        expect(key not in result, f"duplicate key {key}")
        result[key] = value
    return result


def parse(source, file):
    try:
        if file in ("cargoToml", "cargoLock"):
            return tomllib.loads(source)
        return json.loads(source, object_pairs_hook=unique, parse_constant=invalid_constant)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{FILES[file]}: {exc}") from exc


def invalid_constant(_value):
    raise ValueError("invalid JSON number")


def table(obj, key, where):
    entry = obj.get(key, {})
    expect(isinstance(entry, dict), f"{where}: expected table {key}")
    return entry


def engine_source(value):
    return isinstance(value, str) and bool(re.search(
        r"(?:^chirality-engine(?:-|$)|(?:^|[:/])sgttomas/chirality-engine(?:\.git)?(?:[?#/]|$))", value, re.I))


def cargo_dependencies(section, label="Cargo.toml"):
    for name, values in section.items():
        if not isinstance(values, dict):
            continue
        path = f"{label}.{name}"
        if name in ("dependencies", "dev-dependencies", "build-dependencies", "replace") or label == "Cargo.toml.patch":
            for alias, entry in values.items():
                item = entry if isinstance(entry, dict) else {}
                package = item.get("package", alias.split(":")[0])
                if engine_source(item.get("git")) or engine_source(package) or engine_source(alias):
                    yield path, alias, package, item
        else:
            yield from cargo_dependencies(values, path)


def read_cargo(manifest, lock):
    dependencies = table(manifest, "dependencies", "Cargo.toml")
    revision = table(dependencies, ADAPTER, "Cargo.toml").get("rev")
    expect(isinstance(revision, str) and re.fullmatch("[0-9a-f]{40}", revision),
           f"Cargo.toml: {ADAPTER} needs one full revision in dependencies")
    declared = set()
    for path, alias, package, item in cargo_dependencies(manifest):
        where = f"{path}.{alias}"
        expect(isinstance(package, str) and (alias != ADAPTER or package == ADAPTER),
               f"{where}: unexpected package")
        expect(item.get("git") == REPOSITORY and not {"path", "branch", "tag", "registry", "workspace"} & item.keys(),
               f"{where}: expected the Engine HTTPS Git repository only")
        expect(item.get("rev") == revision, f"{where}: conflicting Engine revision")
        declared.add(package)

    locked = Counter()
    expected_source = f"git+{REPOSITORY}?rev={revision}#{revision}"
    for entry in lock["package"]:
        name, source = entry["name"], entry.get("source")
        if name in declared or engine_source(name) or engine_source(source):
            expect(source == expected_source,
                   f"Cargo.lock: {name} must use the HTTPS repository and full Cargo.toml revision in query and fragment")
            locked[name] += 1
    for name in sorted(REQUIRED | declared | locked.keys()):
        expect(locked[name] == 1, f"Cargo.lock: expected exactly one {name}, found {locked[name]}")
    return revision, sorted(locked)


def check_npm(manifest, lock, revision):
    spec = f"git+{REPOSITORY}#{revision}::path:packages/ui"
    packages = table(lock, "packages", "package-lock.json")

    def require_spec(value, label):
        expect(value == spec, f"{label}: expected the selected HTTPS Engine revision and packages/ui subpath")

    def dependencies(obj, label):
        for key in ("dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "overrides"):
            for name, value in table(obj, key, label).items():
                if isinstance(value, dict) and key == "overrides":
                    expect(name != UI and not name.startswith(UI + "@"), f"{label}: ambiguous UI override")
                    dependencies({"overrides": value}, f"{label}.overrides.{name}")
                elif name == UI or name.startswith(UI + "@") or engine_source(value):
                    require_spec(value, f"{label}.{key}.{name}")

    root = table(packages, "", "package-lock.json")
    ui = table(packages, f"node_modules/{UI}", "package-lock.json")
    require_spec(table(manifest, "dependencies", "package.json").get(UI), "package.json")
    require_spec(table(root, "dependencies", "package-lock.json root").get(UI), "package-lock.json root")
    require_spec(ui.get("resolved"), "package-lock.json resolved")
    dependencies(manifest, "package.json")
    for path, item in packages.items():
        label = f"package-lock.json {path or 'root'}"
        dependencies(item, label)
        named_ui = path.endswith("node_modules/" + UI)
        if named_ui or item.get("name") == UI or engine_source(item.get("resolved")):
            expect(not item.get("link"), f"{label}: unexpected Engine link")
            expect(not named_ui or item.get("name", UI) == UI, f"{label}: unexpected package name")
            require_spec(item.get("resolved"), label)


def read_pins(files):
    parsed = {key: parse(files[key], key) for key in FILES}
    revision, crates = read_cargo(parsed["cargoToml"], parsed["cargoLock"])
    check_npm(parsed["npmPackage"], parsed["npmLock"], revision)
    return {"revision": revision, "crates": crates}


def read_desktop(desktop):
    return read_pins({key: (desktop / name).read_text(encoding="utf-8") for key, name in FILES.items()})


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--stdin"]:
            result = read_pins(json.load(sys.stdin, object_pairs_hook=unique))
        elif len(sys.argv) == 1:
            result = read_desktop(Path(__file__).resolve().parents[1] / "apps/desktop")
        else:
            raise ValueError("usage: engine_pins.py [--stdin]")
        print(json.dumps(result))
    except (AttributeError, KeyError, OSError, TypeError, ValueError) as exc:
        sys.exit(f"Invalid Engine pin: {exc}")
