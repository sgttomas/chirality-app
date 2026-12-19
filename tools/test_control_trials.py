"""Exercise each check in isolation on clean, changed and disabled copies of the checkout."""

from contextlib import contextmanager
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
import unittest

import changed_mutations
from check_structure import ROOT
from engine_pins import read_desktop
from verify_engine import APP, cargo_checkout, export_engine


class ControlTrials(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = TemporaryDirectory(prefix="verification-cases-")
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name).resolve() / "app"
        cls.root.mkdir()
        cls.desktop = cls.root / "apps/desktop"
        cls.env = {**os.environ, "CODEX_HOME": str(cls.root.parent / "home"), "PYTHONDONTWRITEBYTECODE": "1",
                   "CARGO_NET_OFFLINE": "true", "NO_COLOR": "1"}
        for var in ("GITHUB_SHA", "GITHUB_OUTPUT", "GITHUB_STEP_SUMMARY", "VERIFIED_HEAD", "VERIFIED_BASE"):
            cls.env.pop(var, None)
        tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT, text=True)
        for relative in filter(None, tracked.split("\0")):
            source = ROOT / relative
            if not source.is_file() or source.is_symlink():
                raise ValueError(f"Missing regular input for trial: {relative}")
            (cls.root / relative).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, cls.root / relative)
        shutil.copytree(APP / "node_modules", cls.desktop / "node_modules", symlinks=True,
                        ignore=shutil.ignore_patterns(".vite", ".vite-temp", ".vitest-cache"))
        cls.git("init", "-q", "-b", "main")
        cls.git("add", ".")
        cls.git("commit", "-qm", "Control")
        cls.git("switch", "-qc", "changes")

    @classmethod
    def git(cls, *args):
        return subprocess.check_output(["git", "-c", "user.name=Fixture", "-c", "user.email=test@example.invalid",
                                        "-c", "core.hooksPath=/dev/null", "-c", "commit.gpgSign=false", *args],
                                       text=True, cwd=cls.root, env=cls.env).strip()

    @contextmanager
    def change(self, path, old, new):
        file = self.root / path
        content = file.read_text()
        self.assertEqual(content.count(old), 1, f"Refresh the comparison for {path}: {old!r}")
        self.assertNotEqual(old, new)
        try:
            file.write_text(content.replace(old, new))
            yield
        finally:
            file.write_text(content)

    def trial(self, command, *, error=None, cwd=None):
        outcome = subprocess.run(command, cwd=cwd or self.root, env=self.env, capture_output=True, text=True, timeout=180)
        combined = outcome.stdout + outcome.stderr
        if error is None:
            self.assertEqual(outcome.returncode, 0, combined[-1500:])
        else:
            self.assertNotEqual(outcome.returncode, 0, combined[-1500:])
            self.assertIn(error, combined, combined[-1500:])
        return outcome.stdout

    def test_order_and_forbidden_comment(self):
        structure = [sys.executable, "tools/tracked_inputs.py"]
        self.trial(structure)
        with self.change("AGENTS.md", "Every pull request receives", "Some pull requests receive"):
            self.trial(structure, error="Reconcile independent review")
        for contract, name in [("IF-14", "work/src/index.ts"), ("IF-15", "src/agent.ts"),
                               ("IF-17", "src/study/Contribution.tsx")]:
            with self.change("execution/PRODUCT_STRUCTURE.md", f"| {name} | free | exists |",
                             "| missing.ts | free | exists |"):
                self.trial(structure, error="Reconcile " + contract)
        with self.change("execution/PRODUCT_STRUCTURE.md", "| MOD-02, MOD-03, MOD-04, MOD-05 | React",
                         "| MOD-07 | React"):
            self.trial(structure, error="depends on a missing or later unit")
            with self.change("tools/check_structure.py", "require(providers <= edges.keys(),",
                             "require(True,"):
                self.trial(structure, error="Unexpected desktop providers")
        hygiene = [sys.executable, "tools/source_hygiene.py"]
        self.trial(hygiene)
        with self.change("apps/desktop/src/main.tsx", "void boot();", "void boot(); // FIXME"):
            observed = self.trial(hygiene, error="deferral")
            self.assertEqual(json.loads(observed)["errors"][0]["path"], "apps/desktop/src/main.tsx")
            with self.change("tools/source_hygiene.py", "if MARKER.search(value):", "if False:"):
                self.trial(hygiene)

    def test_safety_and_warrants(self):
        safety = ["node", ".github/scripts/safety-scan.mjs"]
        self.trial(safety)
        name = "example/history.jsonl"
        path = self.root / name
        path.parent.mkdir()
        path.write_text("{}\n")
        self.git("add", name)
        try:
            self.trial(safety, error="forbidden tracked path")
            with self.change(".github/scripts/safety-scan.mjs", "for (const rule of FORBIDDEN_PATHS)",
                             "for (const rule of [])"):
                self.trial(safety)
        finally:
            self.git("rm", "-q", "-f", name)
        workflow = [sys.executable, "tools/check_workflows.py"]
        self.trial(workflow)
        path = ".github/workflows/checks.yml"
        original = (self.root / path).read_text()
        line = next(row for row in original.splitlines() if "Preserve strict desktop type" in row)
        with self.change(path, line, ""):
            self.trial(workflow, error="Typecheck: missing specific one-line warrant")
            with self.change("tools/check_workflows.py", "if not found or len(found[2].split()) < 4:",
                             "if not found: continue\n        if len(found[2].split()) < 4:"):
                self.trial(workflow)

    def test_restored_workflow_dependencies(self):
        command = [sys.executable, "tools/tracked_inputs.py"]
        self.trial(command)
        for consumer, ref in [("03-04", "AC-003"), ("03-04", "AC-002"), ("03-02", "AC-003"),
                              ("01-06", "IF-09"), ("01-06", "IF-12")]:
            name = f"execution/PKG-{consumer[:2]}/DEL-{consumer}/deliverable.yaml"
            target = "execution/" + ("PRODUCT_STRUCTURE.md" if ref.startswith("IF-")
                                     else "PKG-01/DEL-01-06/ScopeOfWork.md") + "::" + ref
            with self.subTest(consumer=consumer, ref=ref), self.change(name, target, target + "-other"):
                self.trial(command, error=f"DEL-{consumer} needs one workflow link")
                with self.change("tools/tracked_inputs.py", "    check_workflow_links(root, structure)", ""):
                    self.trial(command)
        with self.change("AGENTS.md", "run from the App repository root", "run from the selected Library root"):
            self.trial(command, error="Reconcile the project query")
        self.trial(command)

    def test_request_binding(self):
        engine = self.root.parent / "engine"
        pin = read_desktop(APP)
        export_engine(cargo_checkout(APP, pin), pin["revision"], engine)
        check = [sys.executable, "-B", "-c", """
from pathlib import Path
from engine_commands import check_commands
print(len(check_commands(Path('../../engine'), Path('../apps/desktop/node_modules/@chirality/engine-ui'))))
"""]
        cwd = self.root / "tools"
        self.assertEqual(self.trial(check, cwd=cwd).strip(), "27")
        client = "apps/desktop/node_modules/@chirality/engine-ui/src/engine/commands.ts"
        with self.change(client, "request: RequestId", "request: ThreadId"):
            self.trial(check, cwd=cwd, error="Client signature differs for answer")
            with self.change("tools/engine_commands.py", "expect(arguments(js_args) ==", "expect(True or arguments(js_args) =="):
                self.assertEqual(self.trial(check, cwd=cwd).strip(), "27")

    def test_real_caller_and_ineffective_assertion(self):
        output = self.root.parent / "caller.json"
        command = [self.desktop / "node_modules/.bin/vitest", "run", "src/workflow-choice.test.tsx",
                   "--reporter=json", "--outputFile", output]

        def exercise(error=None):
            output.unlink(missing_ok=True)
            self.trial(command, cwd=self.desktop, error=error)
            return json.loads(output.read_text())

        self.assertTrue(exercise()["success"])
        drafts = "apps/desktop/node_modules/@chirality/engine-ui/src/state/drafts.ts"
        with self.change(drafts, "workflow: d.workflow?.id ?? null", 'workflow: d.workflow ? "other" : null'):
            failed = exercise("caller.json")
            self.assertEqual(failed["numFailedTests"], 4)
            for test in failed["testResults"][0]["assertionResults"]:
                if test["status"] == "failed":
                    self.assertIn("sends ", test["fullName"])
                    self.assertIn("to match object", " ".join(test["failureMessages"]))
            with self.change("apps/desktop/src/workflow-choice.test.tsx", "workflow: choice.path, text:",
                             "workflow: expect.any(String), text:"):
                weakened = exercise()
                self.assertTrue(weakened["success"])
                observations = [test["meta"]["observation"] for test in weakened["testResults"][0]["assertionResults"]]
                self.assertEqual([row["workflow"] for row in observations if "chosen" in row], ["other"] * 4)

    def compare_variants(self):
        """Explicit local trial only. The baseline and restoration each run both language suites."""
        env = {**self.env, "CARGO_INCREMENTAL": "0", "CARGO_TERM_COLOR": "never",
               "CARGO_TARGET_DIR": str(self.root.parent / "native-target")}
        head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
        cases = [
            ("web", "apps/desktop/src/workflows.ts", '"software-decomp",', '"missing-method",', "estimate"),
            ("rust", "apps/desktop/src-tauri/src/lib.rs", "vec![workflows]", "vec![]", "pinned_editions"),
        ]
        for language, file, before, after, witness in cases:
            with self.subTest(language=language):
                times = {}

                def run(phase):
                    start = time.monotonic()
                    outcome, tests = changed_mutations.trial(self.root, language, env, 480)
                    times[phase] = round(time.monotonic() - start, 3)
                    return outcome, tests

                self.assertEqual(run("baseline"), ("passed", []))
                with self.change(file, before, after):
                    outcome, failures = run("variant")
                    self.assertEqual(outcome, "caught")
                    self.assertTrue(any(witness in test for test in failures))
                self.assertEqual(run("restored"), ("passed", []))
                print("Mutation timing " + json.dumps({"head": head, "language": language, "seconds": times}),
                      flush=True)

    def test_unimported_change_and_removal(self):
        file = "apps/desktop/src/unreached.ts"

        # One real test is enough to show whether V8 accounts for a file it never imports.
        def report(error=None):
            exercise = "import changed_coverage as c; raise SystemExit(c.main(web_tests=('src/pin.test.ts',)))"
            command = [sys.executable, "-c", exercise, "--base", "main"]
            return json.loads(self.trial(command, cwd=self.root / "tools", error=error))["files"]

        self.assertFalse(report())
        (self.root / file).write_text("export const result = 42;\n")
        self.git("add", file)
        self.git("commit", "-qm", "Add untested line")
        try:
            rows = report(error="uncovered")
            self.assertEqual([(row["path"], row["uncovered"]) for row in rows], [(file, [1])])
            with self.change("tools/changed_coverage.py", "if counts[n] == 0", "if False"):
                self.git("commit", "-qam", "Omit missed lines")
                self.assertFalse(report()[0]["uncovered"])
        finally:
            self.git("rm", "-q", file)
            self.git("restore", "--source=main", "--staged", "--worktree", "tools/changed_coverage.py")
            self.git("commit", "-qm", "Restore the control")
        self.assertFalse(report())

    def test_review_signal_independence(self):
        file = ".github/scripts/review-routing.mjs"
        checks = {
            "checks": "apps/desktop/src/entry.test.tsx",
            "interfaces": "apps/desktop/src/workflows.ts",
            "scope": "execution/PKG-01/DEL-01-09/ScopeOfWork.md",
            "consequential": "apps/desktop/src/App.tsx",
            "authority": "init-prompt.md",
        }
        def review(name):
            code = """
import {classifyFiles} from './.github/scripts/classify-changes.mjs';
console.log(JSON.stringify(classifyFiles([process.argv[1]]).review));
"""
            result = json.loads(self.trial(["node", "--input-type=module", "-e", code, name]))
            self.assertTrue(result["required"])
            return result["reasons"]

        clean = review("README.md")
        for key, name in checks.items():
            self.assertFalse(clean[key])
            before = review(name)
            self.assertTrue(before[key])
            with self.change(file, "return { required: true, reasons,", "reasons." + key + " = []; return { required: true, reasons,"):
                self.assertEqual(review(name), {**before, key: []})

    def tearDown(self):
        self.assertEqual(self.git("status", "--porcelain"), "")


if __name__ == "__main__":
    unittest.main()
