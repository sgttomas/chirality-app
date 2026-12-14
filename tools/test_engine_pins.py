"""Independent single-input changes to both manifests and both locks."""

import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest

from engine_pins import read_pins


ROOT = Path(__file__).resolve().parents[1]
FILES = {"cargoToml": "apps/desktop/src-tauri/Cargo.toml",
         "cargoLock": "apps/desktop/src-tauri/Cargo.lock",
         "npmPackage": "apps/desktop/package.json",
         "npmLock": "apps/desktop/package-lock.json"}
ENGINE = "https://github.com/sgttomas/chirality-engine.git"
UI = "@chirality/engine-ui"
CRATES = {
    "chirality-engine", "chirality-engine-tauri", "chirality-engine-core", "chirality-engine-adapters",
    "chirality-engine-anchor", "chirality-engine-install", "chirality-engine-mcp",
}


def inputs():
    return {key: (ROOT / name).read_text() for key, name in FILES.items()}


def variants(base):
    manifest, lock = base["cargoToml"], base["cargoLock"]
    npm, resolved = json.loads(base["npmPackage"]), json.loads(base["npmLock"])
    spec = npm["dependencies"][UI]
    rev = spec.split("#")[-1].split("::")[0]
    other = ("f" if rev[0] != "f" else "a") * 40
    original = next(line for line in manifest.splitlines() if line.startswith("chirality-engine-tauri ="))
    conflict = original.replace(rev, other)
    source = f"git+{ENGINE}?rev={rev}#{rev}"
    ui_entry = "node_modules/" + UI
    yield "clean", base, None
    for label, line in [
        ("order", f'chirality-engine-tauri = {{ rev = "{rev}", git = "{ENGINE}" }}'),
        ("space", "  " + original.replace(" = ", "  =  ")),
        ("comment", original + " # selection"),
        ("features", original[:-2] + ', features = [] }'),
    ]:
        yield label, {**base, "cargoToml": manifest.replace(original, line)}, None

    for label, value in [
        ("revision", conflict), ("bare", f'engine = "{rev}"'),
        ("branch", original[:-2] + ', branch = "main" }'), ("scheme", original.replace("https:", "ssh:")),
        ("repository", original.replace("sgttomas", "elsewhere")), ("short", original.replace(rev, rev[:8])),
        ("conflict last", original + "\n" + conflict), ("conflict first", conflict + "\n" + original),
        ("conflict last table", original + "\n[dev-dependencies]\n" + conflict),
        ("conflict first table", conflict + "\n[dev-dependencies]\n" + original),
        ("conflict target", original + "\n[target.'cfg(unix)'.dependencies]\n" + conflict),
        ("conflict alias", original + '\nother = { package = "chirality-engine-tauri", path = "elsewhere" }'),
    ]:
        yield label, {**base, "cargoToml": manifest.replace(original, value)}, "Cargo.toml"

    for name in sorted(CRATES):
        block = next(b for b in lock.split("[[package]]") if b.startswith(f'\nname = "{name}"\n'))
        for label, change in [
            ("missing", ""), ("repeated", "[[package]]" + block + "[[package]]" + block),
            ("fragment", "[[package]]" + block.replace("#" + rev, "#" + other)),
            ("query", "[[package]]" + block.replace("rev=" + rev, "rev=" + other)),
            ("different", "[[package]]" + block.replace(rev, other)),
            ("http", "[[package]]" + block.replace("https:", "http:")),
        ]:
            yield f"{name} {label}", {**base, "cargoLock": lock.replace("[[package]]" + block, change)}, "Cargo.lock"

    fourth = '\n[[package]]\nname = "new-client"\nversion = "1.0.0"\nsource = "' + source + '"\n'
    yield "undeclared same-revision crate", {**base, "cargoLock": lock + fourth}, "unexpected chirality-engine crate"
    declared = original.replace("chirality-engine-tauri =", "new-client =")
    valid = manifest.replace(original, original + "\n" + declared)
    yield "additional valid crate", {**base, "cargoToml": valid, "cargoLock": lock + fourth}, None
    local = 'new-client = { path = "../local" }'
    foreign = declared.replace(ENGINE, "https://example.invalid/local.git").replace(rev, other)
    for label, cargo in [
        ("patch source", valid + f'\n[patch."{ENGINE}"]\n' + local),
        ("patch unknown", manifest + f'\n[patch."{ENGINE}"]\nside = {{ path = "../side" }}'),
        ("override after", valid + "\n[dev-dependencies]\n" + local),
        ("override before", manifest.replace(original, original + "\n" + local) + "\n[dev-dependencies]\n" + declared),
        ("foreign source", manifest + "\n[dev-dependencies]\n" + foreign),
        ("target", valid + "\n[target.'cfg(unix)'.dependencies]\n" + local),
        ("renamed", valid + '\n[dev-dependencies]\nsecondary = { package = "new-client", path = "../local" }'),
        ("registry", manifest.replace(original, original[:-2] + ', registry-index = "https://example.invalid" }')),
    ]:
        yield label, {**base, "cargoToml": cargo, "cargoLock": lock + fourth}, "Cargo.toml"
    for label, old, new in (("revision", rev, other), ("transport", "https:", "ssh:")):
        yield "extra locked " + label, {**base, "cargoLock": lock + fourth.replace(old, new)}, "Cargo.lock"
        for group in ("build-dependencies", "dev-dependencies"):
            line = original.replace("chirality-engine-tauri =", "new-client =").replace(old, new)
            extended = (manifest.replace("[build-dependencies]", "[build-dependencies]\n" + line)
                        if group == "build-dependencies" else manifest + "\n[dev-dependencies]\n" + line + "\n")
            yield f"extra {group} {label}", {**base, "cargoToml": extended, "cargoLock": lock + fourth}, "Cargo.toml"

    for label, bad in [("revision", spec.replace(rev, other)), ("bare", rev), ("scheme", spec.replace("https", "ssh")),
                       ("subpath", spec.replace("packages/ui", "packages/other")), ("missing", None)]:
        updated = json.loads(base["npmPackage"])
        updated["dependencies"][UI] = bad
        yield f"npm {label}", {**base, "npmPackage": json.dumps(updated)}, "package.json"
        for where in ("root", "resolved"):
            updated = json.loads(base["npmLock"])
            if where == "root":
                updated["packages"][""]["dependencies"][UI] = bad
            else:
                updated["packages"][ui_entry]["resolved"] = bad
            yield f"npm {where} {label}", {**base, "npmLock": json.dumps(updated)}, "package-lock.json"

    shadow = {**npm, "devDependencies": {**npm["devDependencies"], UI: spec.replace(rev, other)}}
    yield "extra npm", {**base, "npmPackage": json.dumps(shadow)}, "package.json"
    for label, entry in [
        ("unselected subpath", spec.replace("#" + rev, "")),
        ("npm alias", "npm:" + UI + "@0.1.0"),
        ("npm alias without version", "npm:" + UI),
        ("github shorthand", "github:sgttomas/chirality-engine#other"),
    ]:
        for group in ("dependencies", "devDependencies", "overrides"):
            value = {**npm, group: {**npm.get(group, {}), "alternate": entry}}
            yield label + " " + group, {**base, "npmPackage": json.dumps(value)}, "package.json"
        value = json.loads(base["npmLock"])
        value["packages"][""]["devDependencies"]["alternate"] = entry
        yield label + " locked", {**base, "npmLock": json.dumps(value)}, "package-lock.json"
    for label, content in [("linked", {"link": True}), ("renamed npm", {"name": "other"})]:
        value = json.loads(base["npmLock"])
        value["packages"]["node_modules/" + UI].update(content)
        yield label, {**base, "npmLock": json.dumps(value)}, "package-lock.json"
    value = json.loads(base["npmLock"])
    value["packages"]["node_modules/alternate"] = {"resolved": spec}
    yield "alternate locked name", {**base, "npmLock": json.dumps(value)}, "package-lock.json"
    yield "second lock tree", {**base, "npmLock": json.dumps({**resolved, "dependencies": {UI: {}}})}, "package-lock.json"
    yield "unknown lock format", {**base, "npmLock": json.dumps({**resolved, "lockfileVersion": 2})}, "package-lock.json"
    yield "empty lock", {**base, "cargoLock": ""}, "Cargo.lock"
    yield "array root", {**base, "npmPackage": "[]"}, "package.json"
    value = json.loads(base["npmLock"])
    value["packages"]["node_modules/other"] = None
    yield "missing record", {**base, "npmLock": json.dumps(value)}, "package-lock.json"
    resolved["packages"]["node_modules/lib/" + ui_entry] = {"resolved": spec.replace(rev, other)}
    yield "extra npm locked", {**base, "npmLock": json.dumps(resolved)}, "package-lock.json"
    duplicated = base["npmPackage"].replace('"dependencies": {', '"dependencies": {}, "dependencies": {')
    yield "duplicate JSON", {**base, "npmPackage": duplicated}, "package.json"


class EnginePins(unittest.TestCase):
    def test_sources(self):
        base = inputs()
        for label, files, reason in variants(base):
            with self.subTest(label=label):
                if label != "clean":
                    self.assertNotEqual(base, files)
                if reason:
                    with self.assertRaisesRegex(ValueError, reason):
                        read_pins(files)
                else:
                    actual = read_pins(files)
                    self.assertIn(f"#{actual['revision']}::path:packages/ui", base["npmPackage"])
                    expected = CRATES | ({"new-client"} if label == "additional valid crate" else set())
                    self.assertEqual(set(actual["crates"]), expected)

    def test_preinstall(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            for file in FILES.values():
                (root / file).parent.mkdir(exist_ok=True, parents=True)
            program = """
                import {checkEnginePins} from "./.github/scripts/safety-scan.mjs";
                const [root, ...names] = process.argv.slice(1);
                console.log(JSON.stringify(checkEnginePins(root, new Set(names))));
            """

            def scan(paths):
                return json.loads(subprocess.check_output(
                    ["node", "--input-type=module", "-e", program, root, *paths], cwd=ROOT, text=True))

            for label, files, reason in variants(inputs()):
                with self.subTest(label=label):
                    for key, path in FILES.items():
                        (root / path).write_text(files[key])
                    errors = scan(FILES.values())
                    if reason:
                        self.assertIn(reason, " ".join(errors))
                    else:
                        self.assertEqual(errors, [])
            for missing in FILES.values():
                self.assertIn(missing, " ".join(scan(set(FILES.values()) - {missing})))
            self.assertTrue(scan([]))


if __name__ == "__main__":
    unittest.main()
