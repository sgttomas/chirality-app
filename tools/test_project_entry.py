"""Run with LIBRARY_ROOT set to the selected Library checkout, outside this repository."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
import yaml


APP = Path(__file__).resolve().parents[1]
QUERY = [sys.executable, "-P", "-m", "tools.deliverables", "--project", "."]


def git(folder, *args):
    return subprocess.check_output(
        ["git", "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
         "-c", "commit.gpgSign=false", "-c", "core.hooksPath=/dev/null", *args],
        cwd=folder, text=True,
    ).strip()


class ProjectEntry(unittest.TestCase):
    def setUp(self):
        self.library = Path(os.environ["LIBRARY_ROOT"]).resolve(strict=True)
        self.assertTrue((self.library / "tools/deliverables/__main__.py").is_file())
        self.env = {**os.environ, "PYTHONPATH": str(self.library), "PYTHONDONTWRITEBYTECODE": "1"}
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.project = Path(temp.name) / "Example project"
        self.project.mkdir()
        git(self.project, "init", "-q", "-b", "main")
        for number, name, needs in [
            ("01", "source.ts", "[]"),
            ("02", "client.ts", "[{from: DEL-90-01, condition: Read the selected input.}]"),
        ]:
            identifier = "DEL-90-" + number
            folder = self.project / "execution/PKG-90" / identifier
            folder.mkdir(parents=True)
            (folder / "deliverable.yaml").write_text(
                f"id: {identifier}\nneeds: {needs}\ncode_paths: [{name}]\n"
            )
            (self.project / name).write_text("export const value = 1\n")
        (self.project / ".gitignore").write_text("apps/desktop/src-tauri/library/\n")
        git(self.project, "add", ".")
        git(self.project, "commit", "-qm", "Original example")
        git(self.project, "switch", "-qc", "topic")
        (self.project / "source.ts").write_text("export const value = 2\n")
        git(self.project, "commit", "-qam", "Change the source")

    def query(self, cwd, *args, command=QUERY, expected=0):
        call = subprocess.run([*command, *args], cwd=cwd, env=self.env, text=True, capture_output=True)
        self.assertEqual(call.returncode, expected, call.stderr or call.stdout)
        result = json.loads(call.stdout)
        if expected == 0:
            self.assertEqual(result["errors"], [])
            self.assertEqual(result["basis"]["revision"], git(self.project, "rev-parse", "HEAD"))
            self.assertEqual(result["basis"]["project"], ".")
        return result

    def check_example(self, cwd):
        result = self.query(cwd, "neighborhood", "DEL-90-02")
        self.assertEqual([n["from"] for n in result["upstream"]], ["DEL-90-01"])
        result = self.query(cwd, "touches", "origin/main...HEAD" if cwd != self.project else "main...HEAD")
        self.assertEqual(result["relevant"], {"DEL-90-01": ["source.ts"]})
        self.assertEqual(self.query(cwd, "touches", "HEAD...HEAD")["relevant"], {})
        self.assertTrue(self.query(cwd, "touches", "absent...HEAD", expected=2)["errors"])

    def test_project_context(self):
        prefix = 'PYTHONPATH="$LIBRARY_ROOT" ' + " ".join(["python3", *QUERY[1:]])
        instruction = [line for line in (APP / "AGENTS.md").read_text().splitlines()
                       if line.startswith("`<query>` is ")]
        self.assertEqual(len(instruction), 1)
        self.assertTrue(instruction[0].startswith(f"`<query>` is `{prefix}`, run from the App repository root"))
        previous = [*QUERY[:-1], str(self.project)]
        self.assertTrue(self.query(self.library, "check", command=previous, expected=2)["errors"])
        self.check_example(self.project)

    def test_new_sources_reach_their_consumers(self):
        shutil.copytree(APP / "execution", self.project / "execution", dirs_exist_ok=True)
        git(self.project, "add", "execution")
        git(self.project, "commit", "-qm", "App declarations")
        caller, startup = "DEL-01-06", "DEL-02-03"
        workspace = {caller, startup, "DEL-02-04", "DEL-03-01", "DEL-04-02", "DEL-04-03"}
        cases = {
            "apps/desktop/src/nested/control.ts": workspace,
            "apps/desktop/index.html": workspace,
            "apps/desktop/src/App.tsx": workspace,
            "apps/desktop/work/choice.ts": {"DEL-02-04", "DEL-04-01", "DEL-04-03"},
            "apps/desktop/library.json": {caller, "DEL-01-03", "DEL-02-04"},
            "apps/desktop/src-tauri/src/nested/window.rs": {startup, "DEL-02-04"},
            "execution/PRODUCT_STRUCTURE.md": {"DEL-03-01", "DEL-04-01", "DEL-04-03"},
        }
        for name, expected in cases.items():
            with self.subTest(name=name):
                path = self.project / name
                path.parent.mkdir(parents=True, exist_ok=True)
                with path.open("a") as f:
                    f.write("Changed input\n")
                git(self.project, "add", name)
                git(self.project, "commit", "-qm", "Vary one input")
                result = self.query(self.project, "touches", "HEAD")
                observed = {key for key, files in result["relevant"].items() if name in files}
                self.assertFalse(expected - observed, f"{name} missed {expected - observed}")

    def test_distinct_uses_of_the_workflow_choice(self):
        shutil.copytree(APP / "execution", self.project / "execution", dirs_exist_ok=True)
        source = self.project / "execution/PKG-03/DEL-03-04/deliverable.yaml"
        scope = source.with_name("ScopeOfWork.md")
        original = source.read_text()
        commitment = scope.read_bytes()

        def inputs():
            result = self.query(self.project, "neighborhood", "DEL-01-06")
            return {(row["consumer"], row["evidence"].split("::")[-1]) for row in result["downstream"]}

        expected = {("DEL-03-04", "AC-002"), ("DEL-03-04", "AC-003"), ("DEL-03-02", "AC-003")}
        self.assertLessEqual(expected, inputs())
        data = yaml.safe_load(original)
        data["needs"] = [row for row in data["needs"] if not
                         (row["from"] == "DEL-01-06" and row["evidence"].endswith("::AC-003"))]
        source.write_text(yaml.safe_dump(data))
        self.assertEqual(expected - inputs(), {("DEL-03-04", "AC-003")})
        source.write_text(original)
        self.assertLessEqual(expected, inputs())
        self.assertEqual(scope.read_bytes(), commitment)

    def test_staged_copy(self):
        staged = self.project / "apps/desktop/src-tauri/library/example/execution"
        shutil.copytree(self.project / "execution", staged)
        errors = self.query(self.project, "check", expected=2)["errors"]
        self.assertTrue(any("duplicate identity" in error for error in errors))
        clean = self.project.parent / "Clean copy"
        git(self.project, "clone", "--quiet", "--no-hardlinks", str(self.project), str(clean))
        self.check_example(clean)
        self.assertTrue(staged.is_dir())


if __name__ == "__main__":
    unittest.main()
