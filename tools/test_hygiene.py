from pathlib import Path
import unittest

from changes import Change, Comparison
from source_hygiene import inspect, scrutiny


class SourceHygiene(unittest.TestCase):
    def test_markers_comments_and_literal_data(self):
        markers = ["TODO", "FIXME", "HACK", "XXX", "WORKAROUND", "DEPRECATED"]
        history = ["PR #12", "DEL-01-06", "SOW-123", "review round 4", "our session notes"]
        for name, leader in [("file.ts", "//"), ("tool.mjs", "//"), ("view.tsx", "//"),
                             ("src/lib.rs", "//"), ("check.py", "#")]:
            with self.subTest(file=name):
                text = "\n".join(leader + " " + value for value in markers + history)
                results = inspect({name: text})
                self.assertEqual([(r.line, r.rule) for r in results],
                                 list(enumerate(["deferral"] * len(markers) + ["history"] * len(history), 1)))
        self.assertEqual(inspect({
            "strings.py": 'x = "# TODO"\ny = """ignore # PR #1\n# WORKAROUND"""',
            "strings.rs": 'fn main(){ let a = r##"/* HACK */"##; let b = "// XXX"; }',
            "strings.tsx": 'const el = <span title="// FIXME">TODO</span>; const re = /XXX/;',
            "example.mjs": '// INPUT=<a folder> npm run test\nconst value = "// DEPRECATED";',
            "valid.ts": '/** Return true when the task is complete. */\n// Closing the view must preserve the pending choice.',
            ".github/scripts/job.mjs": '// Warrant: DEL-01-03/AC-001 — Preserve the full fallback.',
        }), [])
        changed = inspect({".github/scripts/job.mjs": "// Warrant: DEL-01-03/AC-001 — TODO\n// Warrant: PR #4"})
        self.assertEqual([item.rule for item in changed], ["deferral", "history"])

    def test_disabled_code_and_multiline(self):
        sources = {
            "script.py": "# Keep this reason visible.\n# if ok:\n#   run()\n",
            "view.tsx": "/*\n * const old = start();\n */",
            "test.mjs": "// read(item);\n// let value = 1;",
            "lib.rs": 'fn f() { /* outer /* FIXME */\nlet state = input; */ }',
        }
        got = {(f.path, f.line, f.rule) for f in inspect(sources)}
        for path, line in [("script.py", 2), ("script.py", 3), ("view.tsx", 2),
                           ("test.mjs", 1), ("test.mjs", 2), ("lib.rs", 2)]:
            self.assertIn((path, line, "disabled-code"), got)
        self.assertIn(("lib.rs", 1, "deferral"), got)

    def test_suppression_reason_and_ignored_tests(self):
        examples = {
            "a.py": '# noqa: F401\na = 1  # type: ignore[arg-type] -- provider stubs omit this field\n',
            "a.ts": "// @ts-ignore\n// eslint-disable-next-line no-alert -- vendor declarations differ",
            "b.ts": "// biome-ignore lint/style/noVar\n// biome-ignore lint/style/noVar -- embedded script targets older browsers",
            "a.rs": '#[allow(dead_code)]\n#[expect(unused, reason = "external plugin uses this")] fn call(){}',
            "b.rs": '#[cfg_attr(test, allow(unused))]\n#[allow(dead_code, reason = "macro entry point")] fn f(){}',
        }
        findings = inspect(examples)
        for path in examples:
            self.assertEqual([(r.line, r.review_only) for r in findings if r.path == path], [(1, False), (2, True)])
        self.assertEqual({r.rule for r in findings}, {"suppression"})
        ignored = inspect({
            "test_item.py": '@unittest.skip("needs a device")\ndef test_x(): pass',
            "test_expected.py": '@unittest.expectedFailure\ndef test_y(): pass',
            "test_direct.py": '@expectedFailure\ndef test_z(): pass',
            "test.ts": 'test.skip("needs a device", run);',
            "test.mjs": 'test("case", { skip: true }, run);',
            "tool.test.mjs": 'it("case", { "todo": true }, run);',
            "lib.rs": '#[test]\n#[ignore]\nfn skipped() {}',
        })
        self.assertEqual({r.path for r in ignored if r.review_only and r.rule == "test-skip"},
                         {"lib.rs", "test.ts", "test_item.py", "test.mjs", "tool.test.mjs",
                          "test_expected.py", "test_direct.py"})
        self.assertEqual(inspect({"run.mjs": 'test("enabled", { skip: false }, run);'}), [])

    def test_explicit_fixtures_and_review(self):
        fixture = "fixtures/negative.ts"
        issue = "// TODO"
        allowed = frozenset([fixture])
        result = inspect({fixture: issue, "moved.ts": issue, "src/negative.ts": issue}, exclusions=allowed)
        self.assertEqual([item.path for item in result], ["moved.ts", "src/negative.ts"])
        self.assertEqual(inspect({fixture: issue})[0].rule, "deferral")
        edits = tuple(Change(f, "M", frozenset(), frozenset([1])) for f in
                      ("tools/source_hygiene.py", "tools/source_tokens.mjs", "tools/review-markers.json",
                       "tools/changes.py", "src/only.test.ts",
                       "tools/test_example.py", "src/lib.rs"))
        edits += (Change("src/new.rs", "A", frozenset([1]), frozenset()),)
        diff = Comparison(Path("."), "a", "b", edits)
        self.assertEqual({p for p, _ in scrutiny(diff, [])}, {edit.path for edit in edits})

    def test_cannot_parse(self):
        with self.assertRaises(ValueError):
            inspect({"invalid.ts": "export const = "})
        with self.assertRaises(SyntaxError):
            inspect({"invalid.py": "def = 0"})


if __name__ == "__main__":
    unittest.main()
