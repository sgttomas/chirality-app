"""Run the caller, changed coverage or control comparisons at the routed Git revision."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

import changed_coverage as coverage
from changes import Comparison, clean_head, git
from check_structure import require


ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "apps/desktop"


def note(text, *, warning=False):
    print(("::warning::" if warning else "") + text, flush=True)
    summary = os.getenv("GITHUB_STEP_SUMMARY")
    if summary:
        with Path(summary).open("a", encoding="utf-8") as output:
            print(text, file=output)
            print(file=output)


def report_tools(head):
    try:
        _, available = coverage.native_tools()
    except (OSError, StopIteration, IndexError, subprocess.CalledProcessError) as exc:
        note(f"Native coverage probe unavailable at {head}: {exc}", warning=True)
        return {"available": False}
    print(json.dumps({"revision": head, "preinstalled_native_coverage": available}, sort_keys=True), flush=True)
    if not available["available"]:
        note(f"Native coverage provider unavailable at {head}. No installation was attempted.")
    return available


def caller(head, temp):
    report = temp / "workflow.json"
    command = ["node", "scripts/workflow-choice.mjs"]
    with report.open("wb") as output:
        subprocess.run(command, cwd=DESKTOP, check=True, stdout=output)
    subprocess.run([*command, "--verify", report], cwd=DESKTOP, check=True)
    data = json.loads(report.read_text())
    basis = data["basis"]
    require(basis["commit"] == head and basis["tree"] == git(ROOT, "rev-parse", head + "^{tree}").strip(),
            "Caller evidence is for a different revision")
    print(json.dumps(data, sort_keys=True), flush=True)
    note(f"Verified the desktop entry and workflow observations at {head}.")


def changed_lines(diff, tools):
    selected = coverage.selection(diff)
    removed = coverage.previous_lines(diff)
    native = {name: sorted(lines) for name, lines in selected.items() if name.endswith(".rs")}
    missing = {} if tools["available"] else native
    measurable = {name: lines for name, lines in selected.items() if name not in missing}
    if missing:
        note(f"Native coverage UNMEASURED at {diff.head}. The preinstalled Rust tools or {coverage.NATIVE_PROVIDER} are missing. "
             "Review the affected lines and required behaviour independently.", warning=True)
    if removed:
        note(f"Review removed product lines at {diff.base} separately from the new lines at {diff.head}.")
    rows = coverage.assess(diff, measurable, coverage.collect(diff, measurable))
    diff.confirm_head()
    result = {"base": diff.base, "head": diff.head, "files": rows, "removed_lines_for_review": removed,
              "unmeasured_native": missing}
    print(json.dumps(result, sort_keys=True), flush=True)
    for row in rows:
        if row["uncovered"] or row["outside_execution_map"]:
            note(f'{row["path"]} at {diff.head}: uncovered {row["uncovered"]}, '
                 f'outside execution map {row["outside_execution_map"]}. Review the affected behaviour.', warning=True)
    if rows:
        note(f"Measured {len(rows)} changed product files at {diff.head}.")
    return result


def coverage_advice(head, base):
    if not base:
        note(f"Change base unavailable at {head}. Coverage UNMEASURED. Review the diff independently.", warning=True)
        return
    try:
        diff = Comparison.read(ROOT, base, merge_base=False)
        require(diff.head == head, "Changed comparison head")
        return changed_lines(diff, report_tools(head))
    except (ValueError, KeyError, TypeError, OSError) as exc:
        note(f"Coverage UNMEASURED for {base}..{head}: {exc}", warning=True)


CASES = {
    "test_order_and_forbidden_comment", "test_real_caller_and_ineffective_assertion", "test_request_binding",
    "test_review_signal_independence", "test_safety_and_warrants", "test_unimported_change_and_removal",
    "test_restored_workflow_dependencies",
}


def check_cases(methods):
    require(CASES <= set(methods), f"Missing control comparisons: {sorted(CASES - set(methods))}")


def registered_controls(root):
    from check_workflows import parse
    record = root / "execution/PKG-01/DEL-01-08/deliverable.yaml"
    checks = parse(record.read_text())["checks"]
    python = {p for p in checks if p.startswith("tools/test_") and p.endswith(".py")}
    node = {p for p in checks if p.startswith(".github/scripts/") and p.endswith(".test.mjs")}
    for pattern, paths in (("tools/test_*.py", python), (".github/scripts/*.test.mjs", node)):
        found = {p.relative_to(root).as_posix() for p in root.glob(pattern)}
        require(paths and paths == found, f"Check suite registration for {pattern}: {sorted(paths ^ found)}")
    python.remove("tools/test_project_entry.py")
    desktop = {p.removeprefix("apps/desktop/") for p in checks if p.startswith("apps/desktop/")
               and p.endswith((".test.mjs", ".test.ts", ".test.tsx"))}
    required = {"scripts/workflow-choice.test.mjs", "src/project-entry.test.tsx", "src/pin.test.ts",
                "scripts/check-alternatives.test.mjs", "work/tests/alternatives.test.ts"}
    require(required <= desktop, f"Desktop suite registration missing {sorted(required - desktop)}")
    for name in desktop:
        require((root / "apps/desktop" / name).is_file(), f"Missing registered desktop control: {name}")
    return sorted(node), sorted(Path(name).stem for name in python), sorted(desktop)


def check_desktop_results(data, expected, desktop):
    observed = set()
    for file in data["testResults"]:
        name = Path(file["name"]).relative_to(desktop).as_posix()
        tests = file["assertionResults"]
        require(tests and all(case["status"] == "passed" for case in tests),
                f"Empty, skipped or failed desktop control: {name}")
        observed.add(name)
    require(observed == set(expected), f"Desktop controls differ from registration: {sorted(observed ^ set(expected))}")


def desktop_controls(desktop, tests):
    with TemporaryDirectory(prefix="desktop-controls-") as temp:
        output = Path(temp) / "controls.json"
        subprocess.run([desktop / "node_modules/.bin/vitest", "run", *tests, "--reporter=default", "--reporter=json",
                        "--outputFile.json", output], cwd=desktop, check=True)
        check_desktop_results(json.loads(output.read_text()), tests, desktop)


def run_controls():
    from test_control_trials import ControlTrials
    loader = unittest.TestLoader()
    check_cases(loader.getTestCaseNames(ControlTrials))
    node, python, desktop = registered_controls(ROOT)
    result = subprocess.run(["node", "--test", "--test-reporter=tap", *node], cwd=ROOT, stdout=subprocess.PIPE, text=True)
    print(result.stdout, flush=True)
    result.check_returncode()
    totals = {name: int(count) for name, count in re.findall(r"^# (pass|skipped|todo) (\d+)$", result.stdout, re.M)}
    require(totals.get("pass", 0) >= 8 and not totals.get("skipped") and not totals.get("todo"),
            "Missing or skipped routing and scheduling cases")
    desktop_controls(DESKTOP, desktop)
    suite = loader.loadTestsFromNames(python)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    require(result.wasSuccessful() and result.testsRun and not result.skipped, "Missing or failed control comparison")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("check", choices=("caller", "coverage", "controls", "probe"))
    cli.add_argument("--head", default=os.getenv("VERIFIED_HEAD"))
    cli.add_argument("--base", default=os.getenv("VERIFIED_BASE"))
    args = cli.parse_args()
    head = clean_head(ROOT)
    require(args.head == head, "Routed and checked commits differ")
    if os.getenv("GITHUB_EVENT_NAME") != "schedule":
        require(os.getenv("GITHUB_SHA", head) == head, "Event and checked commits differ")
    with TemporaryDirectory(prefix="app-check-") as scratch:
        temp = Path(scratch)
        os.environ.update(CODEX_HOME=str(temp / "home"), CARGO_NET_OFFLINE="true", PYTHONDONTWRITEBYTECODE="1")
        if args.check == "caller":
            caller(head, temp)
        elif args.check == "controls":
            report_tools(head)
            run_controls()
        elif args.check == "probe":
            report_tools(head)
        else:
            coverage_advice(head, args.base)
        require(clean_head(ROOT) == head, "The checkout changed during verification")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, TypeError, ValueError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(f"Harness failed: {exc}")
