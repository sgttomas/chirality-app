"""Exercise the present build map, including changes that would require a new map."""

import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import check_structure as layout


class Structure(unittest.TestCase):
    def setUp(self):
        self.text = (layout.ROOT / "execution/PRODUCT_STRUCTURE.md").read_text()
        self.files = ["apps/desktop/src/main.tsx", "apps/desktop/src-tauri/src/lib.rs", "apps/desktop/work/src/index.ts"]

    def test_inventory(self):
        paths = [*self.files, "apps/desktop/src/main.test.tsx", "apps/desktop/src-tauri/build.rs"]
        self.assertEqual(list(layout.inventory(paths).values()),
                         [layout.WEB, layout.HOST, layout.WORK, layout.OUTSIDE, layout.OUTSIDE])
        with self.assertRaisesRegex(ValueError, "MOD-05 has no tracked"):
            layout.inventory(self.files[:-1])
        with self.assertRaisesRegex(ValueError, "0 dispositions"):
            layout.inventory([*paths, "apps/desktop/work/choice.ts"])
        with self.assertRaisesRegex(ValueError, "2 dispositions"):
            layout.inventory(paths, lambda path: [*layout.dispositions(path), layout.OUTSIDE])
        with self.assertRaisesRegex(ValueError, "no tracked product inputs"):
            layout.inventory(self.files[:1])

    def test_order(self):
        self.assertEqual(layout.live_dependencies(self.text)["MOD-05"], set())
        with self.assertRaisesRegex(ValueError, "Unexpected dependency for MOD-05"):
            layout.live_dependencies(self.text.replace("| none | In-memory TypeScript", "| MOD-04 | In-memory TypeScript"))
        for invalid in ("MOD-07", "MOD-06", "MOD-99"):
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, "missing or later"):
                layout.live_dependencies(self.text.replace("| MOD-02, MOD-03, MOD-04, MOD-05 | React", f"| {invalid} | React"))
        with self.assertRaisesRegex(ValueError, "locations"):
            layout.live_dependencies(self.text.replace("src-tauri/src/", "src-tauri/new/"))

    def test_provider_order(self):
        edited = self.text.replace("| MOD-01, MOD-02, MOD-03 | Native and webview",
                                   "| none | Native and webview")
        with self.assertRaisesRegex(ValueError, "Engine dependencies"):
            layout.live_dependencies(edited)

    def test_resource_population(self):
        config = json.loads((layout.NATIVE / "tauri.conf.json").read_text())
        resources = config["bundle"]["resources"]
        layout.check_resources(config, {})
        for name in list(resources):
            with self.subTest(missing=name), self.assertRaisesRegex(ValueError, "bundle resources"):
                subset = {k: v for k, v in resources.items() if k != name}
                layout.check_resources({"bundle": {"resources": subset}}, {})
        for name in ["library/library-v3.11.0/", "codex/codex-0.174.0/", "../work/leaked.js", "../../../docs/"]:
            bundle = {"resources": {**resources, name: name}}
            with self.subTest(extra=name), self.assertRaisesRegex(ValueError, "bundle resources"):
                layout.check_resources({"bundle": bundle}, {})
            with self.subTest(override=name), self.assertRaisesRegex(ValueError, "release resource"):
                layout.check_resources(config, {"bundle": bundle})
        with self.assertRaisesRegex(ValueError, "release frontend"):
            layout.check_resources(config, {"build": {"frontendDist": "../study"}})

    def test_licence_inputs(self):
        resources = json.loads((layout.NATIVE / "tauri.conf.json").read_text())["bundle"]["resources"]
        # Exercise the ownership rule on a synthetic local licence alongside the actual UI licence.
        resources["../licenses/example/LICENSE"] = "licenses/example/LICENSE"
        sources = ["apps/desktop/licenses/example/LICENSE"]
        owners = {name: layout.HOST for name in sources}
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            inputs = [*sources, "apps/desktop/node_modules/@chirality/engine-ui/LICENSE-IBM-Plex-OFL.txt"]
            for name in inputs:
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).touch()
            layout.check_licence_inputs(root, owners, resources)
            for name in inputs:
                with self.subTest(missing=name):
                    (root / name).unlink()
                    with self.assertRaisesRegex(ValueError, "Missing regular licence input"):
                        layout.check_licence_inputs(root, owners, resources)
                    (root / name).touch()
            for name in sources:
                with self.subTest(untracked=name), self.assertRaisesRegex(ValueError, "Unowned licence input"):
                    layout.check_licence_inputs(root, {k: v for k, v in owners.items() if k != name}, resources)

    def test_host_inputs(self):
        files = layout.output(layout.ROOT, "git", "ls-files", "-z").split("\0")
        owners = layout.inventory(filter(None, files))
        layout.check_host(owners)
        for path in ["apps/desktop/src-tauri/src/main.rs", "apps/desktop/src-tauri/icons/icon.png"]:
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "Unowned"):
                layout.check_host({**owners, path: layout.OUTSIDE})

    def test_work_inputs(self):
        files = layout.output(layout.ROOT, "git", "ls-files", "-z").split("\0")
        owners = layout.inventory(filter(None, files))
        layout.check_work(owners)
        with self.assertRaisesRegex(ValueError, "Missing TypeScript input"):
            layout.check_work({**owners, "apps/desktop/work/src/omitted.ts": layout.WORK})
        self.assertEqual(owners["apps/desktop/work/tests/alternatives.test.ts"], layout.OUTSIDE)
        self.assertEqual(owners["apps/desktop/work/src/index.ts"], layout.WORK)

    def test_move_with_warm_build_info(self):
        compiler = layout.DESKTOP / "node_modules/.bin/tsc"
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            old, new = root / "old", root / "new"
            for directory in (old, new):
                directory.mkdir()
                (directory / "tsconfig.json").write_text(json.dumps({
                    "compilerOptions": {"types": [], "incremental": True, "noEmit": True,
                                        "tsBuildInfoFile": "cache.tsbuildinfo"},
                    "include": ["*.ts"],
                }))
            for name in ["first.ts", "second.ts", "example.test.ts"]:
                (old / name).write_text("export const example = 1;\n")

            def measure(live):
                expected = {p: p.parent.name for p in root.glob("*/*.ts")}
                actual = {}
                for directory in live:
                    subprocess.run([compiler, "-p", "."], cwd=directory, check=True)
                    self.assertTrue((directory / "cache.tsbuildinfo").is_file())
                    actual[directory.name] = {p for p in layout.compiler_inputs(directory)
                                              if p.is_relative_to(root)}
                layout.check_units(expected, actual, {p.name for p in live})

            measure([old])
            (old / "first.ts").rename(new / "first.ts")
            measure([old, new])
            for omitted in (old, new):
                with self.assertRaisesRegex(ValueError, "Missing live compiler units"):
                    measure([p for p in (old, new) if p != omitted])
            config = json.loads((old / "tsconfig.json").read_text())
            config["files"] = ["example.test.ts"]
            config["include"] = []
            (old / "tsconfig.json").write_text(json.dumps(config))
            with self.assertRaisesRegex(ValueError, "second.ts"):
                measure([old, new])
            for name in ["second.ts", "example.test.ts"]:
                (old / name).rename(new / name)
            measure([new])
            self.assertTrue((old / "cache.tsbuildinfo").is_file())

    def test_compiler_inputs(self):
        files = [layout.DESKTOP / "node_modules/@chirality/engine-ui/src/index.ts",
                 layout.DESKTOP / "src/main.tsx"]
        owners = layout.inventory([*self.files, "apps/desktop/index.html"])
        with patch.object(layout, "output", return_value="\n".join(map(str, files))):
            layout.check_web(owners)
            with self.assertRaisesRegex(ValueError, "Unclassified desktop source"):
                layout.check_web({**owners, "apps/desktop/src/rogue.js": layout.WEB})
            with self.assertRaisesRegex(ValueError, "Missing TypeScript input"):
                layout.check_web({**owners, "apps/desktop/src/other.ts": layout.WEB})
            for name in ("src/entry.test.tsx", "src/test-setup.ts", "vite.config.ts"):
                with self.subTest(name=name), self.assertRaisesRegex(ValueError, "test or configuration"):
                    layout.check_web({**owners, "apps/desktop/" + name: layout.OUTSIDE})
        files.append(layout.NATIVE / "src/wrong.ts")
        with patch.object(layout, "output", return_value="\n".join(map(str, files))):
            with self.assertRaisesRegex(ValueError, "Unexpected TypeScript input"):
                layout.check_web({**owners, "apps/desktop/src-tauri/src/wrong.ts": layout.HOST})


class WebImports(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        root = Path(tmp.name)
        cls.desktop = root / "apps/desktop"
        cls.desktop.mkdir(parents=True)
        (root / "tools").mkdir()
        cls.command = root / "tools/check_web.mjs"
        shutil.copy(layout.ROOT / "tools/check_web.mjs", cls.command)
        for name in ["index.html", "package.json", "tsconfig.json", "vite.config.ts"]:
            shutil.copy(layout.DESKTOP / name, cls.desktop / name)
        (cls.desktop / "node_modules").symlink_to(layout.DESKTOP / "node_modules", target_is_directory=True)
        shutil.copytree(layout.DESKTOP / "src", cls.desktop / "src")
        shutil.copytree(layout.DESKTOP / "work", cls.desktop / "work")
        (cls.desktop / "scripts").mkdir()
        shutil.copy(layout.DESKTOP / "scripts/library.mjs", cls.desktop / "scripts/library.mjs")
        shutil.copy(layout.DESKTOP / "scripts/check-study.mjs", cls.desktop / "scripts/check-study.mjs")
        (cls.desktop / "src-tauri").mkdir()
        for name in ["tauri.conf.json", "tauri.release.conf.json"]:
            shutil.copy(layout.NATIVE / name, cls.desktop / "src-tauri" / name)
        cls.source = cls.desktop / "src/App.tsx"
        cls.original = cls.source.read_text()
        cls.files = json.dumps(["index.html", "src/main.tsx", "src/workflows.ts", "src/App.tsx", "src/history.tsx",
                                "src/agent.ts", "src/connect.ts", "src/study/main.tsx", "src/study/Study.tsx",
                                "src/study/Scratchpad.tsx", "src/study/scratchpad.css",
                                "src/study/Contribution.tsx", "src/study/Reply.tsx", "src/study/passages.ts"])

    def run_check(self):
        return subprocess.run(["node", self.command], input=self.files, cwd=self.desktop,
                              capture_output=True, text=True)

    def test_workspace_imports(self):
        self.source.write_text(self.original + "\nconst example = 'import \"vitest\"';\n")
        clean = self.run_check()
        self.assertEqual(clean.returncode, 0, clean.stderr)
        for name in ["./test-setup", "./App.test", "../vite.config", "../scripts/library.mjs",
                     "./study/Study", "./study/scratchpad.css", "../work/src/index",
                     "vitest", "vite", "@chirality/engine-ui/testing", "@chirality/engine-ui/fake", "@tauri-apps/api/core",
                     "@tauri-apps/plugin-dialog"]:
            with self.subTest(specifier=name):
                self.source.write_text(f'import "{name}";\n' + self.original)
                result = self.run_check()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("outside the workspace boundary: " + name, result.stderr)
        for line in ['export * from "./App.test";', 'void import("vitest");', 'void import(other);',
                     'console.log(new URL("../work/src/index.ts", import.meta.url).href);',
                     'new URL(name, import.meta.url);']:
            with self.subTest(statement=line):
                self.source.write_text(line + "\n" + self.original)
                result = self.run_check()
                self.assertNotEqual(result.returncode, 0)
                self.assertRegex(result.stderr, "outside the workspace boundary|computed module input")
        self.source.write_text(self.original)

    def test_external_entry(self):
        entry = self.desktop / "index.html"
        html = entry.read_text()
        try:
            entry.write_text(html.replace("/src/main.tsx", "https://example.invalid/app.js"))
            result = self.run_check()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("local desktop module", result.stderr)
        finally:
            entry.write_text(html)

    def test_history_uses_public_exports(self):
        source = self.desktop / "src/history.tsx"
        original = source.read_text()
        try:
            for name in ("@chirality/engine-ui/testing", "@chirality/engine-ui/fake", "./study/Study"):
                with self.subTest(name=name):
                    source.write_text(f'import "{name}";\n' + original)
                    result = self.run_check()
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("src/history.tsx: outside the workspace boundary: " + name, result.stderr)
        finally:
            source.write_text(original)

    def test_study_inputs(self):
        for file, addition, cause in [
            ("Study.tsx", 'import "../../work/tests/alternatives.test";', "outside the workspace"),
            ("Study.tsx", 'import "@chirality/engine-ui/fake";', "outside the workspace"),
            ("scratchpad.css", '@import "./other.css";', "Unexpected study CSS input"),
            ("scratchpad.css", 'h1 { background: url(image.png) }', "Unexpected study CSS input"),
        ]:
            source = self.desktop / "src/study" / file
            old = source.read_text()
            try:
                source.write_text(addition + "\n" + old)
                result = self.run_check()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(cause, result.stderr)
            finally:
                source.write_text(old)

    def test_production_excludes_work_including_lazy_chunks(self):
        def build():
            return subprocess.run(["npm", "run", "build"], cwd=self.desktop, capture_output=True, text=True)

        worker = self.desktop / "src/side.ts"
        upper = self.desktop / "Work"
        try:
            self.source.write_text(self.original)
            clean = build()
            self.assertEqual(clean.returncode, 0, clean.stderr)
            worker.write_text('import { simulateEffect } from "../work/src/index"; console.log(simulateEffect);')
            if not upper.exists():
                upper.symlink_to("work", target_is_directory=True)
            for statement in ['import { vary } from "../work/src/index"; console.log(vary);',
                              'void import("../work/src/index").then((mod) => console.log(mod.vary));',
                              'console.log(new URL("../work/src/index.ts", import.meta.url).href);',
                              'console.log(new URL("../work/src/index.ts?inline", import.meta.url).href);',
                              'new Worker(new URL("./side.ts", import.meta.url), { type: "module" });',
                              'import { simulateEffect } from "../Work/src/index"; console.log(simulateEffect);']:
                with self.subTest(imported=statement):
                    self.source.write_text(self.original + "\n" + statement + "\n")
                    attempt = build()
                    self.assertNotEqual(attempt.returncode, 0)
                    self.assertIn("Working alternatives entered production", attempt.stderr + attempt.stdout)
        finally:
            self.source.write_text(self.original)
            worker.unlink(missing_ok=True)
            if upper.is_symlink():
                upper.unlink()
        self.assertEqual(build().returncode, 0)

    def test_study_entry_and_production_rebuild(self):
        def comparison():
            result = subprocess.run(["npm", "run", "check:study"], cwd=self.desktop, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            rows = [json.loads(row) for row in result.stdout.splitlines() if row.startswith("{")]
            self.assertEqual([r["mode"] for r in rows], ["production", "study", "production"])
            self.assertEqual(rows[0], rows[2])

        self.source.write_text(self.original)
        comparison()
        extra = self.desktop / "src/study/later.ts"
        extra.write_text('export const later = "trial only";')
        indirect = self.desktop / "src/ordinary.css"
        indirect.write_text('@import "./study/scratchpad.css";')
        try:
            for statement in ['export const later = () => import("./study/later");',
                              'void import("./study/later").then(m => console.log(m.later));',
                              'console.log(new URL("./study/later.ts?inline", import.meta.url).href);',
                              'new Worker(new URL("./study/later.ts", import.meta.url), { type: "module" });',
                              'import "./ordinary.css";',
                              'import "./study/scratchpad.css";']:
                with self.subTest(imported=statement):
                    self.source.write_text(self.original + "\n" + statement + "\n")
                    result = subprocess.run(["npm", "run", "build"], cwd=self.desktop, capture_output=True, text=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("Study input entered production", result.stderr + result.stdout)
            result = subprocess.run(["npm", "run", "build:study", "--", "--outDir", "dist"],
                                    cwd=self.desktop, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Use a separate study output", result.stderr + result.stdout)
        finally:
            extra.unlink()
            indirect.unlink()
            self.source.write_text(self.original)
        comparison()


if __name__ == "__main__":
    unittest.main()
