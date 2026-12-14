"""Run the caller, changed coverage or control comparisons at the routed Git revision."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

import changed_coverage as coverage
from changes import Comparison, clean_head, git
from check_structure import require


ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "apps/desktop"
TARGET = "cargo-llvm-cov 0.8.7"


def note(text, *, warning=False):
    print(("::warning::" if warning else "") + text, flush=True)
    summary = os.getenv("GITHUB_STEP_SUMMARY")
    if summary:
        with Path(summary).open("a", encoding="utf-8") as output:
            print(text, file=output)
            print(file=output)


def native_tools():
    rust = subprocess.check_output(["rustc", "-vV"], text=True).splitlines()
    target = next(line.removeprefix("host: ") for line in rust if line.startswith("host: "))
    sysroot = subprocess.check_output(["rustc", "--print", "sysroot"], text=True).strip()
    directory = Path(sysroot) / "lib/rustlib" / target / "bin"
    present = [tool for tool in ("llvm-profdata", "llvm-cov") if os.access(directory / tool, os.X_OK)]
    provider = "absent"
    if shutil.which("cargo-llvm-cov"):
        provider = subprocess.check_output(["cargo", "llvm-cov", "--version"], text=True).strip()
    return {"rust": rust[0], "host": target, "provider": provider, "rust_tools": present,
            "available": provider == TARGET and len(present) == 2}


def report_tools(head):
    available = native_tools()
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
        note(f"Native coverage UNMEASURED at {diff.head}. The preinstalled Rust tools or {TARGET} are missing. "
             "Hold integration for local evidence and independent reproduction at this revision.", warning=True)
    if removed:
        note(f"Review removed product lines at {diff.base} separately from the new lines at {diff.head}.")
    rows = coverage.assess(diff, measurable, coverage.collect(diff, measurable))
    diff.confirm_head()
    result = {"base": diff.base, "head": diff.head, "files": rows, "removed_lines_for_review": removed,
              "unmeasured_native": missing}
    print(json.dumps(result, sort_keys=True), flush=True)
    require(not any(row["uncovered"] for row in rows), "Uncovered changed product lines")
    if rows:
        note(f"Measured {len(rows)} changed product files at {diff.head}.")
    return result


CASES = {
    "test_order_and_forbidden_comment", "test_real_caller_and_ineffective_assertion", "test_request_binding",
    "test_review_signal_independence", "test_safety_and_warrants", "test_unimported_change_and_removal",
    "test_comparable_variants",
}


def check_cases(methods):
    require(CASES <= set(methods), f"Missing control comparisons: {sorted(CASES - set(methods))}")


def run_controls():
    from test_control_trials import ControlTrials
    loader = unittest.TestLoader()
    check_cases(loader.getTestCaseNames(ControlTrials))
    subprocess.run(["node", "--test", ".github/scripts/routing.test.mjs", ".github/scripts/nightly.test.mjs"],
                   cwd=ROOT, check=True)
    subprocess.run([DESKTOP / "node_modules/.bin/vitest", "run", "scripts/workflow-choice.test.mjs",
                    "src/project-entry.test.tsx", "src/pin.test.ts"], cwd=DESKTOP, check=True)
    suite = loader.loadTestsFromNames(["test_structure", "test_hygiene", "test_changed_coverage",
                                       "test_changed_mutations", "test_engine_pins", "test_engine_identity",
                                       "test_harness", "test_control_trials"])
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
            tools = report_tools(head)
            if not args.base:
                note(f"Change base unavailable at {head}. Coverage UNMEASURED. Require independent review of the diff.",
                     warning=True)
            else:
                diff = Comparison.read(ROOT, args.base, merge_base=False)
                require(diff.head == head, "Changed comparison head")
                changed_lines(diff, tools)
        require(clean_head(ROOT) == head, "The checkout changed during verification")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, TypeError, ValueError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(f"Harness failed: {exc}")
