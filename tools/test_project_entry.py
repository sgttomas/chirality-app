"""Run with LIBRARY_ROOT set to the selected Library checkout, outside this repository."""

import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest


APP = Path(__file__).resolve().parents[1]
QUERY = ["python3", "-P", "-m", "tools.deliverables", "--project", "."]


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
        prefix = 'PYTHONPATH="$LIBRARY_ROOT" ' + " ".join(QUERY)
        instruction = [line for line in (APP / "AGENTS.md").read_text().splitlines()
                       if line.startswith("`<query>` is ")]
        self.assertEqual(len(instruction), 1)
        self.assertTrue(instruction[0].startswith(f"`<query>` is `{prefix}`, run from the App repository root"))
        previous = [*QUERY[:-1], str(self.project)]
        self.assertTrue(self.query(self.library, "check", command=previous, expected=2)["errors"])
        self.check_example(self.project)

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
