import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import changed_mutations as mutations
from changes import Comparison


class Mutations(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.report = self.root / "result.json"

    def test_status_is_not_a_test_result(self):
        def status(code, rows, success=False):
            data = {"success": success, "testResults": [{"assertionResults": [
                {"status": s, "fullName": "entry", "failureMessages": ["wrong"] if s == "failed" else []}
                for s in rows]}]}
            self.report.write_text(json.dumps(data))
            return mutations.web_outcome(code, self.report)

        self.assertEqual(status(1, ["failed"]), ("caught", ["entry"]))
        self.assertEqual(status(0, ["passed"], True), "passed")
        self.assertEqual(status(0, [], True), "no-tests")
        self.assertEqual(status(0, ["passed", "skipped"], True), "skipped")
        self.assertEqual(status(1, ["passed"]), "failed-run")
        self.assertEqual(mutations.rust_outcome(101, "error: could not compile"), "failed-run")
        self.assertEqual(mutations.rust_outcome(0, "test result: ok. 0 passed; 0 failed; 0 ignored;"), "no-tests")
        self.assertEqual(mutations.rust_outcome(101, "test tests::library ... FAILED"), ("caught", ["tests::library"]))

    def test_timeout_and_failed_compilation(self):
        code, _ = mutations.run([sys.executable, "-c", "import time; time.sleep(5)"], self.root, {}, 0.05)
        self.assertIsNone(code)
        with patch.object(mutations, "run", return_value=(1, "compile error")) as cmd:
            self.assertEqual(mutations.trial(self.root, "rust", {}, 2), ("invalid", []))
            self.assertEqual(cmd.call_count, 1)
        with patch.object(mutations, "run", side_effect=[(0, ""), (None, "")]):
            self.assertEqual(mutations.trial(self.root, "web", {}, 2), ("timeout", []))

    def test_wrong_baseline_earns_no_credit(self):
        m = mutations.Variant("x.ts", 0, 1, 1, 1, "b", "flip")
        diff = Comparison(self.root, "base", "head", ())
        with patch.object(mutations, "product_sources", return_value={m.path: "web"}), \
                patch.object(mutations, "prepare", return_value=self.root), \
                patch.object(mutations, "trial", return_value=("caught", ["a test"])) as trial:
            with self.assertRaisesRegex(ValueError, "baseline"):
                mutations.exercise(diff, [m], 5)
            self.assertEqual(trial.call_count, 1)

    def test_variant_span_and_restore(self):
        path = self.root / "x.ts"
        path.write_text("const x = true;\n")
        original = path.read_bytes()
        span = {"start": {"line": 1, "column": 11}, "end": {"line": 1, "column": 15}}
        item = {"file": "x.ts", "span": span, "replacement": "false", "name": "flip"}
        source = {"x.ts": "web"}
        v = mutations.variant(self.root, item, "web", source)
        with self.assertRaisesRegex(ValueError, "Empty variant"):
            mutations.variant(self.root, {**item, "replacement": "true"}, "web", source)
        seen = []

        def fake_trial(*_):
            seen.append(path.read_bytes())
            return "passed", []

        with patch.object(mutations, "product_sources", return_value=source), \
                patch.object(mutations, "prepare", return_value=self.root), \
                patch.object(mutations, "trial", side_effect=fake_trial), patch.object(Comparison, "confirm_head"):
            diff = Comparison(self.root, "base", "head", ())
            result = mutations.exercise(diff, [v], 2)
            self.assertEqual(result[1]["result"], "survived")
            self.assertEqual(seen, [original, b"const x = false;\n", original])
            self.assertEqual(path.read_bytes(), original)

    def test_web_generation_selects_only_changed_spans(self):
        relative = "apps/desktop/src/main.tsx"
        diff = Comparison(mutations.ROOT, "base", "HEAD", ())
        lines = (diff.root / relative).read_text().splitlines()
        boot = lines.index("void boot();") + 1
        selected = mutations.choose(diff, {relative: {boot}})
        self.assertEqual([(v.name, v.line) for v in selected], [("omit call", boot)])
        self.assertEqual(mutations.choose(diff, {relative: {1}}), [])

    def test_alternatives_are_selected_without_a_ui_import(self):
        relative = "apps/desktop/work/src/index.ts"
        diff = Comparison(mutations.ROOT, "base", "HEAD", ())
        lines = (diff.root / relative).read_text().splitlines()
        line, = [i for i, value in enumerate(lines, 1) if 'follow === "follow"' in value]
        candidates = mutations.choose(diff, {relative: {line}})
        self.assertTrue(candidates)
        self.assertTrue(all(c.path == relative and c.line <= line <= c.last for c in candidates))


if __name__ == "__main__":
    unittest.main()
