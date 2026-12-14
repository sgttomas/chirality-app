import copy
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import changed_coverage as coverage
from changes import Comparison, hunk_lines


class ChangedCoverage(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.web = "apps/desktop/src/entry.ts"
        self.native = "apps/desktop/src-tauri/src/main.rs"
        self.git("init", "-q", "-b", "main")
        self.work = "apps/desktop/work/src/index.ts"
        for file in (self.web, self.native, self.work):
            self.write(file, "// earlier source\n")
        self.commit()
        self.git("switch", "-qc", "example")
        self.write(self.web, "// revised source\nstart();\n")
        self.write(self.native, "// revised source\nfn main() { run(); }\n")
        self.commit()
        self.diff = Comparison.read(self.root, "main")

    def git(self, *args):
        subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=fixture@example.invalid",
                        "-c", "commit.gpgSign=false", "-c", "core.hooksPath=/dev/null", *args],
                       cwd=self.root, check=True)

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)

    def commit(self):
        self.git("add", ".")
        self.git("commit", "-qm", "Controlled input")

    def measure(self, data):
        return coverage.Measurement(self.diff.head, coverage.fingerprints(self.root, data), data)

    def test_modified_entries_new_unit_and_explicit_gaps(self):
        new = "apps/desktop/src/unused.ts"
        self.write(new, "export const value = 3;\n")
        self.commit()
        self.diff = Comparison.read(self.root, "main")
        selected = coverage.selection(self.diff)
        self.assertEqual(selected, {self.native: {1, 2}, self.web: {1, 2}, new: {1}})
        unit = self.measure({self.web: {2: 0}, self.native: {2: 0}, new: {1: 0}})
        caller = self.measure({self.web: {2: 1}})
        host = self.measure({self.native: {2: 1}})

        def misses(*reports):
            results = coverage.assess(self.diff, selected, reports)
            self.assertEqual(next(r for r in results if r["path"] == self.web)["outside_execution_map"], [1])
            return {r["path"]: r["uncovered"] for r in results if r["uncovered"]}

        self.assertEqual(misses(unit), {self.web: [2], self.native: [2], new: [1]})
        self.assertEqual(misses(unit, caller, host), {new: [1]})
        self.assertEqual(misses(unit, host), {self.web: [2], new: [1]})
        self.assertEqual(misses(unit, caller), {self.native: [2], new: [1]})
        with self.assertRaisesRegex(ValueError, "population"):
            misses(caller, host)

    def test_missing_stale_and_incomplete(self):
        selected = {self.web: {2}}
        report = self.measure({self.web: {2: 1}})
        self.assertEqual(coverage.assess(self.diff, selected, [report])[0]["uncovered"], [])
        for bad in [[], [self.measure({self.native: {2: 1}})], [self.measure({self.web: {}})],
                    [self.measure({self.web: {3: 1}})], [self.measure({self.web: {2: -1}})],
                    [coverage.Measurement("other", report.hashes, report.counts)],
                    [coverage.Measurement(self.diff.head, {}, report.counts)]]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                coverage.assess(self.diff, selected, bad)
        self.write(self.web, "modified();\n")
        with self.assertRaisesRegex(ValueError, "clean checkout"):
            self.diff.confirm_head()
        with self.assertRaisesRegex(ValueError, "changed"):
            coverage.assess(self.diff, selected, [report])

    def test_document_only_and_move(self):
        self.write("docs/guide.md", "# Heading\n")
        self.commit()
        self.assertEqual(coverage.selection(Comparison.read(self.root, "HEAD^")), {})
        self.git("mv", self.web, "apps/desktop/src/next entry.ts")
        self.commit()
        diff = Comparison.read(self.root, "HEAD^")
        self.assertEqual({c.status for c in diff.changes}, {"D", "A"})
        self.assertEqual(coverage.selection(diff), {"apps/desktop/src/next entry.ts": {1, 2}})
        self.assertEqual(coverage.previous_lines(diff), {self.web: [1, 2]})
        self.assertEqual(hunk_lines("@@ -3,0 +4,2 @@\n@@ -10 +11,0 @@\n"), ({4, 5}, {10}))
        with self.assertRaises(ValueError):
            Comparison.read(self.root, "missing")

    def test_working_alternatives_in_the_denominator(self):
        self.write(self.work, "export const ignored = false;\n")
        self.commit()
        diff = Comparison.read(self.root, "HEAD^")
        self.assertEqual(coverage.selection(diff), {self.work: {1}})
        self.assertEqual(coverage.previous_lines(diff), {self.work: [1]})
        with self.assertRaisesRegex(ValueError, "population"):
            coverage.assess(diff, coverage.selection(diff), [])

    def test_study_source_and_one_non_executable_stylesheet(self):
        entry = "apps/desktop/src/study/main.tsx"
        self.write(entry, "boot();\n")
        self.write(coverage.STUDY_STYLE, ".study { margin: 0 }\n")
        self.commit()
        diff = Comparison.read(self.root, "HEAD^")
        self.assertEqual(coverage.selection(diff), {entry: {1}})
        with self.assertRaisesRegex(ValueError, "population"):
            coverage.assess(diff, coverage.selection(diff), [])
        self.write("apps/desktop/src/study/other.css", ".other { margin: 0 }\n")
        self.commit()
        with self.assertRaisesRegex(ValueError, "Unclassified desktop source"):
            coverage.selection(Comparison.read(self.root, "HEAD^"))

    def test_removal_whole_file_mixed_and_document_only(self):
        folder = self.root / "tools"
        folder.mkdir()
        for name in ("changed_coverage", "changed_mutations", "changes", "check_structure"):
            shutil.copy(Path(__file__).with_name(name + ".py"), folder)
        other = "apps/desktop/src/main.tsx"
        self.write(other, "start();\nif (start.project) store.selectProject(start.project);\n")
        self.commit()

        def compare(status, removed):
            for name in ("changed_coverage", "changed_mutations"):
                with self.subTest(tool=name, expected=removed):
                    result = subprocess.run([sys.executable, folder / (name + ".py"), "--base", "HEAD^"],
                                            cwd=self.root, capture_output=True, text=True)
                    self.assertEqual(result.returncode, status, result.stderr or result.stdout)
                    report = json.loads(result.stdout)
                    self.assertEqual(report["removed_lines_for_review"], removed)
                    self.assertEqual(report["result"], "removed product source needs review" if removed
                                     else "no changed product lines")

        self.write(other, "start();\n")
        self.commit()
        compare(2, {other: [2]})
        (self.root / other).unlink()
        self.commit()
        compare(2, {other: [1]})
        self.write("docs/example.md", "Describe the case")
        self.commit()
        compare(0, {})
        self.write(self.web, "startAgain();\n")
        self.write(self.native, "// revised source\n")
        self.commit()
        diff = Comparison.read(self.root, "HEAD^")
        self.assertEqual(coverage.selection(diff), {self.web: {1}})
        self.assertEqual(coverage.previous_lines(diff), {self.web: [1, 2], self.native: [2]})

    def test_line_numbers_follow_git(self):
        self.write(self.web, 'const title = "a\u2028b";\nstart();')
        self.assertEqual(coverage.line_count(self.root / self.web), 2)

    def test_web_map(self):
        path = str(self.root / self.web)
        span = {"start": {"line": 2}, "end": {"line": 2}}
        full = {"path": path, "statementMap": {"0": span}, "s": {"0": 1},
                "branchMap": {"0": {"line": 2, "locations": [span, span]}}, "b": {"0": [1, 0]},
                "fnMap": {"0": {"loc": span}}, "f": {"0": 1},
                "meta": {"lastStatement": 1, "lastBranch": 1, "lastFunction": 1}}

        def read(record):
            return coverage.read_web(self.root, json.dumps({path: record}))

        self.assertEqual(read(full)[self.web], {2: 0})
        for key, replacement in (("s", {}), ("path", "/another.ts"), ("b", {"0": [1]}),
                                 ("statementMap", {}), ("branchMap", {}), ("fnMap", {}), ("f", {})):
            with self.subTest(key=key), self.assertRaises(ValueError):
                read({**full, key: replacement})
        with self.assertRaises(KeyError):
            read({k: v for k, v in full.items() if k != "statementMap"})

    def test_llvm_regions(self):
        file = {"filename": str(self.root / self.native),
                "segments": [[2, 1, 0, True, True, False], [2, 10, 0, False, False, False]]}

        def read(*files):
            return coverage.read_native(self.root, json.dumps({
                "type": "llvm.coverage.json.export", "data": [{"files": list(files)}],
            }))

        self.assertEqual(read(file)[self.native], {2: 0})
        export = "SF:" + file["filename"] + "\nDA:2,0\nend_of_record\n"
        coverage.compare_native_lines(self.root, read(file), export)
        for corrupt in ("", export.replace("2,0", "2,1"), export.replace("2,0", "1,0"),
                        export.replace("end_of_record", ""), export + export):
            with self.subTest(corrupt=corrupt), self.assertRaises(ValueError):
                coverage.compare_native_lines(self.root, read(file), corrupt)
        bad = copy.deepcopy(file)
        bad["segments"].pop()
        for records in ([file, file], [bad], [{**file, "filename": "other/main.rs"}]):
            with self.subTest(records=records), self.assertRaises(ValueError):
                read(*records)

    def test_native_provider_must_be_preinstalled(self):
        selected = {self.native: {2}}
        with patch.object(coverage, "native_tools", return_value=(self.root, {"available": False})), \
                patch.object(coverage, "product_sources", return_value={self.native: "rust"}), \
                patch.object(subprocess, "run") as run:
            with self.assertRaisesRegex(ValueError, "Need preinstalled"):
                coverage.collect(self.diff, selected)
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
