"""Challenge the tests on a committed diff. Each variant runs on a disposable copy."""

from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tarfile
from tempfile import TemporaryDirectory
import time

from changed_coverage import DESKTOP, NATIVE, ROOT, previous_lines, product_sources, selection
from changes import Comparison
from check_structure import require


@dataclass(frozen=True)
class Variant:
    path: str
    start: int
    end: int
    line: int
    last: int
    replacement: str
    name: str


def variant(root, row, language, sources):
    path = (NATIVE / row["file"]).as_posix() if language == "rust" else row["file"]
    require(sources.get(path) == language, f"Unknown variant source: {path}")
    text = (root / path).read_bytes().decode()
    lines = text.split("\n")

    def offset(pos):
        line, column = pos["line"], pos["column"]
        require(1 <= line <= len(lines) and 1 <= column <= len(lines[line - 1].rstrip("\r\n")) + 1, f"Bad span in {path}")
        return sum(len(row) + 1 for row in lines[:line - 1]) + column - 1

    first, last = row["span"]["start"], row["span"]["end"]
    start, end = offset(first), offset(last)
    require(start < end and text[start:end] != row["replacement"], f"Empty variant in {path}")
    return Variant(path, start, end, first["line"], last["line"], row["replacement"], row["name"])


def choose(diff, selected):
    sources = product_sources(diff.root, diff.head)
    result = []
    for kind in ("web", "rust"):
        names = sorted(name for name in selected if sources[name] == kind)
        if not names:
            continue
        if kind == "rust":
            version = subprocess.check_output(["cargo", "mutants", "--version"], text=True).strip()
            require(version == "cargo-mutants 27.1.0", f"Expected cargo-mutants 27.1.0, found {version}")
            raw = subprocess.check_output(["cargo", "mutants", "--list", "--json",
                                           "--cargo-arg=--locked", "--cargo-arg=--offline"],
                                          cwd=diff.root / NATIVE, text=True)
        else:
            raw = subprocess.check_output(["node", "tools/web_variants.mjs", *names], cwd=diff.root, text=True)
        for item in json.loads(raw):
            change = variant(diff.root, item, kind, sources)
            if set(range(change.line, change.last + 1)) & selected.get(change.path, set()):
                result.append(change)
    return result


def run(cmd, cwd, env, timeout):
    proc = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            start_new_session=True, text=True)
    try:
        output, _ = proc.communicate(timeout=timeout)
        return proc.returncode, output
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        proc.communicate()
        return None, ""


def web_outcome(status, report):
    if not report.exists():
        return "no-tests" if status == 0 else "failed-run"
    output = json.loads(report.read_text())
    tests = [test for file in output["testResults"] for test in file["assertionResults"]]
    if not tests or not any(t["status"] in ("passed", "failed") for t in tests):
        return "no-tests"
    failed = [t["fullName"] for t in tests if t["status"] == "failed" and t["failureMessages"]]
    if status == 1 and failed:
        return "caught", failed
    if status == 0 and output["success"] and all(t["status"] == "passed" for t in tests):
        return "passed"
    return "skipped" if status == 0 else "failed-run"


def rust_outcome(status, log):
    failed = re.findall(r"^test (.+) \.\.\. FAILED$", log, re.M)
    if status == 101 and failed:
        return "caught", failed
    if status != 0:
        return "failed-run"
    totals = re.findall(r"test result: ok\. (\d+) passed; \d+ failed; (\d+) ignored;", log)
    if not totals or not any(int(n) for n, _ in totals):
        return "no-tests"
    return "skipped" if any(int(n) for _, n in totals) else "passed"


def trial(folder, kind, env, timeout):
    app = folder / DESKTOP
    report = folder.parent / "tests.json"
    report.unlink(missing_ok=True)
    if kind == "web":
        cwd = app
        build = ["npm", "run", "typecheck"]
        test = [app / "node_modules/.bin/vitest", "run", "--reporter=json", "--outputFile", report]
    else:
        cwd = folder / NATIVE
        test = ["cargo", "test", "--offline", "--locked"]
        build = [*test, "--no-run"]
    code, _ = run(build, cwd, env, timeout)
    if code is None:
        return "timeout", []
    if code != 0:
        return "invalid", []
    code, log = run(test, cwd, env, timeout)
    if code is None:
        return "timeout", []
    outcome = web_outcome(code, report) if kind == "web" else rust_outcome(code, log)
    return outcome if isinstance(outcome, tuple) else (outcome, [])


def prepare(diff, directory):
    root = directory / "source"
    root.mkdir()
    archive = directory / "inputs.tar"
    subprocess.run(["git", "archive", "--format=tar", "-o", archive, diff.head], cwd=diff.root, check=True)
    with tarfile.open(archive) as tree:
        tree.extractall(root, filter="data")
    modules = diff.root / DESKTOP / "node_modules"
    require(modules.is_dir() and not modules.is_symlink(), "Install local desktop dependencies before exercising variants")
    shutil.copytree(modules, root / DESKTOP / "node_modules", symlinks=True,
                    ignore=shutil.ignore_patterns(".vite", ".vite-temp", ".vitest-cache"))
    return root


def exercise(diff, variants, timeout):
    results = []
    sources = product_sources(diff.root, diff.head)
    with TemporaryDirectory(prefix="app-variants-") as temp:
        directory = Path(temp)
        root = prepare(diff, directory)
        env = {**os.environ, "CARGO_NET_OFFLINE": "true", "CODEX_HOME": str(directory / "home"),
               "CARGO_TERM_COLOR": "never", "CARGO_INCREMENTAL": "0"}
        for kind in ("web", "rust"):
            group = [v for v in variants if sources[v.path] == kind]
            if not group:
                continue
            started = time.monotonic()
            baseline, _ = trial(root, kind, env, timeout)
            results.append({"language": kind, "case": "baseline", "result": baseline,
                            "seconds": round(time.monotonic() - started, 3)})
            if baseline != "passed":
                raise ValueError(f"{kind} baseline {baseline}, no variants credited")
            for change in group:
                path = root / change.path
                original = path.read_bytes()
                require(original == (diff.root / change.path).read_bytes(), f"Input changed: {change.path}")
                text = original.decode()
                modified = text[:change.start] + change.replacement + text[change.end:]
                require(modified != text, f"Unchanged variant in {change.path}")
                started = time.monotonic()
                try:
                    path.write_text(modified)
                    outcome, tests = trial(root, kind, env, timeout)
                finally:
                    path.write_bytes(original)
                results.append({"language": kind, "case": change.name, "path": change.path,
                                "line": change.line, "last_line": change.last,
                                "result": "survived" if outcome == "passed" else outcome,
                                "failed_tests": tests, "seconds": round(time.monotonic() - started, 3)})
            restored, _ = trial(root, kind, env, timeout)
            require(restored == "passed", f"Restored {kind} control {restored}")
            results.append({"language": kind, "case": "restored", "result": restored})
    diff.confirm_head()
    return results


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--base", required=True)
    cli.add_argument("--direct", action="store_true", help="compare the exact before commit of a push")
    cli.add_argument("--list", action="store_true", help="show selected variants without testing them")
    cli.add_argument("--timeout", type=int, default=240, help="seconds per compile or test invocation")
    args = cli.parse_args()
    require(args.timeout > 0, "A positive time limit is required")
    diff = Comparison.read(ROOT, args.base, merge_base=not args.direct)
    selected = selection(diff)
    variants = choose(diff, selected)
    unsupported = {}
    for path, lines in selected.items():
        covered = {i for v in variants if v.path == path for i in range(v.line, v.last + 1)}
        if lines - covered:
            unsupported[path] = sorted(lines - covered)
    removed = previous_lines(diff)
    output = {"base": diff.base, "head": diff.head, "unsupported_lines": unsupported,
              "removed_lines_for_review": removed}
    if removed and not selected:
        output["result"] = "removed product source needs review"
    elif not selected:
        output["result"] = "no changed product lines"
    elif args.list:
        output["planned"] = [asdict(v) for v in variants]
    elif not variants:
        output["result"] = "no supported variants"
    else:
        output["runs"] = exercise(diff, variants, args.timeout)
    diff.confirm_head()
    print(json.dumps(output, indent=2))
    bad = [row["result"] for row in output.get("runs", []) if row["result"] not in ("caught", "passed")]
    if "survived" in bad:
        return 1
    return 2 if bad or ((selected or removed) and not variants) else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError, TypeError, subprocess.CalledProcessError) as exc:
        print(f"Mutation comparison unavailable: {exc}", file=sys.stderr)
        sys.exit(2)
