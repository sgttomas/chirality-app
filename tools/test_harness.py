"""Check step selection, the integration hold and the meaning of missing coverage."""

import copy
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import check_workflows as workflows
from check_structure import ROOT
import harness
from source_hygiene import inspect


class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = (ROOT / workflows.WORKFLOW).read_text()
        cls.document = workflows.parse(cls.source)
        cls.nightly = workflows.parse((ROOT / workflows.NIGHTLY).read_text())
        cls.steps = cls.document["jobs"]["harness"]["steps"]

    def test_hygiene_referrals_reach_router(self):
        examples = [
            ("main.tsx", "// V8 IGNORE NEXT -- vendor branch"),
            ("main.tsx", "// @TS-IGNORE -- vendor type"),
            ("main.tsx", "// ESLINT-DISABLE-NEXT-LINE -- vendor rule"),
            ("main.tsx", "it.runIf(false)('case', handler)"),
            ("main.tsx", "xdescribe('case', handler)"),
            ("main.tsx", "fit('case', handler)"),
            ("main.tsx", "fdescribe('case', handler)"),
            ("probe.py", "@pytest.mark.skipif(True)\ndef test_value(): pass"),
        ]
        script = """
        import { classifyFiles } from './.github/scripts/classify-changes.mjs';
        const changes = JSON.parse(process.argv[1]);
        console.log(JSON.stringify(changes.map(([file, text]) => {
          const result = classifyFiles([file], {lines: new Map([[file, text]])});
          return [result.controls, result.review.reasons.checks.map(r => r.cause)];
        })));
        """
        files = [("apps/desktop/src/" + name if name.endswith("tsx") else "tools/" + name, text)
                 for name, text in examples]
        reports = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", script,
                                                       json.dumps(files)], cwd=ROOT))
        for (file, text), (controls, reasons) in zip(files, reports, strict=True):
            with self.subTest(directive=text):
                findings = inspect({file: text})
                self.assertTrue(findings and all(item.review_only for item in findings))
                self.assertIn("suppression or test selection", reasons)
                self.assertTrue(controls)

    def test_required_steps_and_targets(self):
        workflows.check_steps(ROOT, self.source)
        rows = self.source.splitlines()
        self.assertEqual(len(self.steps), 16)
        self.assertEqual(self.steps[0]["uses"], "actions/checkout@v4")
        for step in self.steps:
            pos = step["__line"] - 1
            name = step.get("name", step.get("uses"))
            self.assertTrue(rows[pos].strip().startswith("# Warrant:"), name)
            omitted = rows[:pos] + rows[pos + 1:]
            with self.subTest(name=name), self.assertRaises(ValueError) as caught:
                workflows.check_steps(ROOT, "\n".join(omitted))
            self.assertIn(name, str(caught.exception))
        purpose = next(line for line in rows if "Require the locked native host" in line)
        for target, reason in [("DEL-01-07/AC-999", "Unresolved"), ("DEL-01-06/AC-002", "expected")]:
            change = purpose.replace("DEL-01-07/AC-001", target)
            with self.assertRaisesRegex(ValueError, "Cargo check.*" + reason):
                workflows.check_steps(ROOT, self.source.replace(purpose, change))
        for before, after in [
            (purpose, purpose + "\n" + purpose),
            ("run: cargo check --locked", "run: echo built"),
            ("run: npm run build", "continue-on-error: true\n        run: npm run build"),
            ("steps.changes.outputs.coverage", "steps.changes.outputs.code"),
            ("steps.changes.outputs.base", "github.sha"),
            ("name: Check source and suppression hygiene", "name: Check source and suppression hygiene\n        if: false"),
            ("run: npm run typecheck", "shell: 'true {0}'\n        run: npm run typecheck"),
            ("working-directory: apps/desktop\n    steps:", "shell: 'true {0}'\n        working-directory: apps/desktop\n    steps:"),
            ("name: checks\n", "name: checks\ndefaults:\n  run:\n    shell: 'true {0}'\n"),
        ]:
            self.assertIn(before, self.source)
            with self.subTest(change=after), self.assertRaises(ValueError):
                workflows.check_steps(ROOT, self.source.replace(before, after))

    def test_step_purpose_includes_all_callers(self):
        for command, old in [("node .github/scripts/safety-scan.mjs", "DEL-02-01/AC-001"),
                             ("actions/setup-node@v4", "DEL-01-04/AC-003"),
                             ("npm ci", "DEL-01-04/AC-003")]:
            step, = [s for s in self.steps if s.get("run", s.get("uses")) == command]
            line = self.source.splitlines()[step["__line"] - 1]
            self.assertIn("DEL-01-07/AC-001", line)
            with self.subTest(command=command), self.assertRaisesRegex(ValueError, "expected DEL-01-07"):
                workflows.check_steps(ROOT, self.source.replace(line, line.replace("DEL-01-07/AC-001", old)))

    def test_required_steps_by_route(self):
        always = {"node .github/scripts/safety-scan.mjs", "node .github/scripts/classify-changes.mjs",
                  "python3 tools/check_workflows.py", "python3 tools/tracked_inputs.py", "actions/checkout@v4"}
        full = always | {"npm ci", "npm run typecheck", "npm run build", "cargo check --locked",
                         "python3 tools/source_hygiene.py", "python3 tools/check_structure.py",
                         "python3 tools/harness.py caller", "python3 tools/harness.py controls",
                         "python3 tools/harness.py coverage", "actions/setup-node@v4", "actions/cache@v4"}
        program = """
        import { classifyFiles, classifyFromEnv } from './.github/scripts/classify-changes.mjs';
        const sets = [[], ["docs/example.md"], ["apps/desktop/foo.toml"], ["apps/desktop/foo.toml", "README.md"],
          [".github/actions/example/action.yml"], ["apps/desktop/README.md"], ["THIRD_PARTY_NOTICES.md"],
          ["apps/desktop/src/main.tsx"], ["apps/desktop/src-tauri/src/main.rs"], [".github/workflows/checks.yml"]];
        console.log(JSON.stringify([classifyFromEnv({GITHUB_EVENT_NAME:"pull_request"}), ...sets.map(f=>classifyFiles(f))]));
        """
        results = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", program], cwd=ROOT))
        for index, data in enumerate(results):
            active = {f"steps.changes.outputs.{key} == 'true'" for key in ["code", "controls", "coverage"] if data[key]}
            selected = {s.get("run", s.get("uses")) for s in self.steps if "if" not in s or s["if"] in active}
            with self.subTest(files=data["files"]):
                self.assertTrue(data["review"]["required"])
                self.assertLessEqual(always, selected)
                if index in [0, 1, 3, 4, 5]:
                    self.assertTrue(data["review"]["uncertainty"])
                    self.assertEqual(selected, full)
                elif index == 2:
                    self.assertEqual(selected, always)
                elif index in [6, 7]:
                    self.assertIn("npm run build", selected)
                    self.assertIn("python3 tools/tracked_inputs.py", selected)
                elif index in [8, 9]:
                    self.assertIn("python3 tools/harness.py coverage", selected)
                else:
                    self.assertIn("python3 tools/harness.py controls", selected)

    def test_push_nightly_and_report_wiring(self):
        workflows.check_main(self.document, self.nightly)
        for kind in ["push", "manual", "unit", "test", "permission", "marker", "main report", "nightly report"]:
            checks, nightly = copy.deepcopy((self.document, self.nightly))
            job = nightly["jobs"]["nightly"]
            if kind == "push":
                checks["on"]["push"]["paths"] = ["apps/**"]
            elif kind == "manual":
                del nightly["on"]["workflow_dispatch"]
            elif kind == "permission":
                job["permissions"]["pull-requests"] = "write"
            elif kind == "marker":
                job["steps"][-1]["run"] = "echo passed"
            elif kind.endswith("report"):
                doc, name = (checks, "report-main-failure") if kind == "main report" else (nightly, "report-failure")
                doc["jobs"][name]["permissions"]["issues"] = "read"
            else:
                target = "cargo test --locked" if kind == "unit" else "python3 tools/harness.py controls"
                job["steps"] = [s for s in job["steps"] if s.get("run") != target]
            with self.subTest(kind=kind), self.assertRaises(ValueError):
                workflows.check_main(checks, nightly)

    def test_disabled_execution(self):
        for name in ["nightly shell", "nightly default", "gate ignored", "gate skipped", "yearly",
                     "report never", "report ignored", "nightly report never", "marker skipped"]:
            checks, nightly = copy.deepcopy((self.document, self.nightly))
            job = nightly["jobs"]["nightly"]
            gate, = [s for s in job["steps"] if s.get("id") == "gate"]
            if name == "nightly shell":
                step, = [s for s in job["steps"] if s.get("run") == "npm test"]
                step["shell"] = "true {0}"
            elif name == "nightly default":
                job["defaults"]["run"]["shell"] = "true {0}"
            elif name == "gate ignored":
                gate["continue-on-error"] = "true"
            elif name == "gate skipped":
                gate["if"] = "false"
            elif name == "yearly":
                nightly["on"]["schedule"][0]["cron"] = "0 9 1 1 *"
            elif name == "marker skipped":
                job["steps"][-1]["if"] = "false"
            elif name == "report ignored":
                checks["jobs"]["report-main-failure"]["steps"][0]["continue-on-error"] = "true"
            else:
                report = nightly["jobs"]["report-failure"] if name.startswith("nightly") else checks["jobs"]["report-main-failure"]
                report["if"] = "false && " + report["if"]
            with self.subTest(name=name), self.assertRaises(ValueError):
                workflows.check_main(checks, nightly)

    def test_cannot_use_another_revision(self):
        wrong = "0" * 40
        with TemporaryDirectory() as tmp:
            env = {**os.environ, "CODEX_HOME": tmp}
            folder = Path(tmp) / "tools"
            folder.mkdir()
            for name in ("harness", "changed_coverage", "changes", "check_structure"):
                shutil.copy(ROOT / "tools" / (name + ".py"), folder)
            for args in (["init", "-q", "-b", "main"], ["add", "tools"], ["commit", "-qm", "Source"]):
                subprocess.run(["git", "-c", "user.name=Fixture", "-c", "user.email=test@example.invalid",
                                "-c", "commit.gpgSign=false", "-c", "core.hooksPath=/dev/null", *args],
                               cwd=tmp, check=True)
            result = subprocess.run([sys.executable, "-B", folder / "harness.py", "caller", "--head", wrong],
                                    cwd=tmp, text=True, capture_output=True, env=env)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Routed and checked commits differ", result.stderr)

    def test_main_holds_and_recovery(self):
        for source in ("checks", "nightly"):
            state = {"checks": "success", "nightly": "success"}
            state[source] = "failure"
            wrong = workflows.landing_plan(**state, armed=[1, 2], overlap_order=[(1, 3)])
            self.assertEqual(wrong, {"reports": [source], "disarm": [1, 2], "repair_only": True,
                                     "keep_unarmed": [3], "ready": False})
            repaired = workflows.landing_plan("success", "success", open_reports=[source])
            self.assertFalse(repaired["repair_only"])
            self.assertFalse(repaired["ready"])
            healthy = workflows.landing_plan("success", "success", armed=[1, 2, 3], overlap_order=[(1, 3)],
                                             open_reports=[source], reviewed_reports=[source])
            self.assertTrue(healthy["ready"])
            self.assertFalse(healthy["repair_only"])
            self.assertEqual(healthy["keep_unarmed"], [3])
            self.assertEqual(healthy["disarm"], [3])
        self.assertTrue(workflows.landing_plan("success", "startup_failure")["repair_only"])
        self.assertFalse(workflows.landing_plan("pending", "success")["ready"])
        self.assertEqual(workflows.landing_plan("failure", "failure")["reports"], ["checks", "nightly"])

    def test_interruption_is_scoped_only_after_diagnosis(self):
        for state in ("timed_out", "cancelled", "failure"):
            unknown = workflows.landing_plan(state, "success", armed=[1, 2])
            self.assertEqual(unknown["disarm"], [1, 2])
            self.assertTrue(unknown["repair_only"])
            scoped = workflows.landing_plan(state, "success", armed=[1, 2, 3], interruptions={"checks": [1, 3]})
            self.assertTrue(scoped["ready"])
            self.assertEqual(scoped["disarm"], [1, 3])
            self.assertEqual(scoped["keep_unarmed"], [1, 3])
            other = workflows.landing_plan(state, "failure", interruptions={"checks": [1]})
            self.assertTrue(other["repair_only"])
        optional = workflows.landing_plan("success", "cancelled", interruptions={"nightly": []})
        self.assertTrue(optional["ready"])
        self.assertEqual(optional["reports"], ["nightly"])
        later = workflows.landing_plan("success", "success", armed=[2], interruptions={"checks": [2]})
        self.assertEqual(later["disarm"], [2])
        self.assertTrue(workflows.landing_plan("success", "success", investigating=True)["repair_only"])

    def test_missing_native_does_not_hide_web(self):
        class Diff:
            head = "head"
            base = "base"

            def confirm_head(self):
                return None

        native = "apps/desktop/src-tauri/src/main.rs"
        web = "apps/desktop/src/main.tsx"
        changes = {native: {4}, web: {51}}
        with patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": ""}), patch("sys.stdout", new_callable=io.StringIO) as log, \
                patch.object(harness.coverage, "selection", return_value=changes), \
                patch.object(harness.coverage, "previous_lines", return_value={}), \
                patch.object(harness.coverage, "collect", return_value=[]) as collect, \
                patch.object(harness.coverage, "assess", return_value=[{"path": web, "uncovered": [], "outside_execution_map": []}]) as assess:
            diff = Diff()
            result = harness.changed_lines(diff, {"available": False})
            self.assertIn("Native coverage UNMEASURED", log.getvalue())
            self.assertEqual(result["unmeasured_native"], {native: [4]})
            collect.assert_called_once_with(diff, {web: {51}})
            assess.return_value = [{"path": web, "uncovered": [51], "outside_execution_map": [52]}]
            harness.changed_lines(diff, {"available": False})
            self.assertIn(f"::warning::{web} at head: uncovered [51], outside execution map [52]", log.getvalue())
            harness.changed_lines(diff, {"available": True})
            collect.assert_called_with(diff, changes)

    def test_missing_coverage_warns_but_failed_tests_still_stop_the_job(self):
        with patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": ""}), patch("sys.stdout", new_callable=io.StringIO) as log, \
                patch.object(harness.Comparison, "read") as read, patch.object(harness, "report_tools"), \
                patch.object(harness, "changed_lines", side_effect=ValueError("stale report")) as measure:
            harness.coverage_advice("head", "")
            read.assert_not_called()
            read.return_value.head = "head"
            harness.coverage_advice("head", "base")
            self.assertIn("Coverage UNMEASURED for base..head: stale report", log.getvalue())
            measure.side_effect = subprocess.CalledProcessError(1, ["vitest", "run"])
            with self.assertRaises(subprocess.CalledProcessError):
                harness.coverage_advice("head", "base")

    def test_no_native_installer(self):
        version = "rustc 1.100.1\nhost: aarch64-apple-darwin\n"
        with patch("changed_coverage.shutil.which", return_value=None), patch("harness.os.access", return_value=False), \
                patch("harness.subprocess.check_output", side_effect=[version, "/no-components"]) as checked:
            self.assertFalse(harness.coverage.native_tools()[1]["available"])
            self.assertEqual([call.args[0] for call in checked.call_args_list],
                             [["rustc", "-vV"], ["rustc", "--print", "sysroot"]])

    def test_dropped_negative_case(self):
        from test_control_trials import ControlTrials
        methods = unittest.TestLoader().getTestCaseNames(ControlTrials)
        self.assertNotIn("compare_variants", methods)
        self.assertNotIn("test_comparable_variants", methods)
        self.assertTrue(callable(ControlTrials.compare_variants))
        harness.check_cases(methods)
        for name in harness.CASES:
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, name):
                harness.check_cases([case for case in methods if case != name])

    def test_registered_suites(self):
        node, python, desktop = harness.registered_controls(ROOT)
        self.assertIn("test_hygiene", python)
        self.assertIn(".github/scripts/routing.test.mjs", node)
        self.assertIn(".github/scripts/nightly.test.mjs", node)
        self.assertIn("scripts/check-alternatives.test.mjs", desktop)
        self.assertIn("work/tests/alternatives.test.ts", desktop)
        location = ROOT / "execution/PKG-01/DEL-01-08/deliverable.yaml"
        record = location.read_text()
        for path in ("tools/test_hygiene.py", ".github/scripts/nightly.test.mjs",
                     "apps/desktop/scripts/check-alternatives.test.mjs", "apps/desktop/work/tests/alternatives.test.ts"):
            before, checks = record.split("\nchecks:\n")
            changed = before + "\nchecks:\n" + checks.replace("  - " + path + "\n", "")
            self.assertNotEqual(record, changed)
            with self.subTest(missing=path), patch.object(Path, "read_text", return_value=changed), \
                    self.assertRaisesRegex(ValueError, "suite registration"):
                harness.registered_controls(ROOT)

    def test_omitted_or_ineffective_desktop_controls(self):
        _, _, tests = harness.registered_controls(ROOT)
        cases = [{"name": str(harness.DESKTOP / path), "assertionResults": [{"status": "passed"}]} for path in tests]
        harness.check_desktop_results({"testResults": cases}, tests, harness.DESKTOP)
        for row in cases:
            with self.subTest(missing=row["name"]), self.assertRaisesRegex(ValueError, "differ from registration"):
                harness.check_desktop_results({"testResults": [c for c in cases if c != row]}, tests, harness.DESKTOP)
        for faulty in [[], [{"status": "pending"}], [{"status": "failed"}]]:
            with self.subTest(fault=faulty), self.assertRaisesRegex(ValueError, "Empty, skipped or failed"):
                harness.check_desktop_results({"testResults": [{**cases[0], "assertionResults": faulty}]},
                                              tests, harness.DESKTOP)

    def test_desktop_control_failure_stops_the_route(self):
        registered = harness.registered_controls(ROOT)
        node = subprocess.CompletedProcess([], 0, stdout="# pass 8\n")
        with patch.object(harness, "registered_controls", return_value=registered), \
                patch.object(harness.subprocess, "run", return_value=node), \
                patch.object(harness, "desktop_controls", side_effect=ValueError("desktop failed")) as desktop, \
                patch.object(unittest.TextTestRunner, "run") as remaining, \
                patch("sys.stdout", new_callable=io.StringIO):
            with self.assertRaisesRegex(ValueError, "desktop failed"):
                harness.run_controls()
            desktop.assert_called_once_with(harness.DESKTOP, registered[2])
            remaining.assert_not_called()


if __name__ == "__main__":
    unittest.main()
