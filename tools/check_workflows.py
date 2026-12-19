"""Check the actual hosted steps and resolve each justification against a local obligation."""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import re
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ".github/workflows/checks.yml"
NIGHTLY = ".github/workflows/nightly.yml"

# A native YAML syntax tree preserves the position of unnamed steps without executing any tags.
PARSE = """
require 'json'
require 'psych'
def decode(node)
  case node
  when Psych::Nodes::Mapping
    result = { '__line' => node.start_line }
    node.children.each_slice(2) do |key, value|
      raise 'expected a scalar key' unless key.scalar?
      raise 'duplicate YAML key ' + key.value if result.key?(key.value)
      result[key.value] = decode(value)
    end
    result
  when Psych::Nodes::Sequence
    node.children.map { |child| decode(child) }
  when Psych::Nodes::Scalar
    node.value
  else
    raise 'expected explicit workflow inputs'
  end
end
documents = Psych.parse_stream(STDIN.read).children
raise 'expected one workflow' unless documents.length == 1
puts JSON.generate(decode(documents.first.root))
"""


def parse(text):
    result = subprocess.run(["ruby", "-e", PARSE], text=True, input=text, capture_output=True)
    if result.returncode:
        raise ValueError(result.stderr.strip())
    return json.loads(result.stdout)


@dataclass(frozen=True)
class Step:
    command: str
    warrant: str
    route: str = ""
    directory: str = ""


HARNESS = (
    Step("actions/checkout@v4", "DEL-01-03/AC-001"),
    Step("node .github/scripts/classify-changes.mjs", "DEL-01-03/AC-004", directory="."),
    Step("node .github/scripts/safety-scan.mjs", "DEL-01-07/AC-001", directory="."),
    Step("python3 tools/check_workflows.py", "DEL-01-03/AC-002", directory="."),
    Step("python3 tools/tracked_inputs.py", "DEL-01-01/AC-001", directory="."),
    Step("actions/setup-node@v4", "DEL-01-07/AC-001", "code"),
    Step("actions/cache@v4", "DEL-01-07/AC-001", "code"),
    Step("npm ci", "DEL-01-07/AC-001", "code"),
    Step("npm run typecheck", "DEL-01-07/AC-001", "code"),
    Step("npm run build", "DEL-01-07/AC-001", "code"),
    Step("cargo check --locked", "DEL-01-07/AC-001", "code", "apps/desktop/src-tauri"),
    Step("python3 tools/check_structure.py", "DEL-01-01/AC-002", "code", "."),
    Step("python3 tools/source_hygiene.py", "DEL-01-02/REQ-001", "code", "."),
    Step("python3 tools/harness.py caller", "DEL-01-06/AC-003", "code", "."),
    Step("python3 tools/harness.py coverage", "DEL-01-04/AC-001", "coverage", "."),
    Step("python3 tools/harness.py controls", "DEL-01-08/AC-003", "controls", "."),
)


def resolve(root, address):
    match = re.fullmatch(r"(DEL-(\d\d)-\d\d)/((?:AC|REQ)-\d\d\d)", address)
    if not match:
        raise ValueError(f"Unknown warrant target {address}")
    name, package, criterion = match.groups()
    path = root / "execution" / ("PKG-" + package) / name / "ScopeOfWork.md"
    text = path.read_text()
    entries = [line for line in text.splitlines() if line.startswith("- **" + criterion + "** — ")]
    if len(entries) != 1 or not entries[0].split(" — ", 1)[1].strip():
        raise ValueError(f"Unresolved or ambiguous warrant {address}")


def check_execution(document, name):
    job = document["jobs"][name]
    for scope in (document, job):
        defaults = scope.get("defaults", {}).get("run", {})
        if defaults.get("shell", "bash") != "bash":
            raise ValueError(f"{name}: unexpected default shell")
    if job.get("continue-on-error", "false") != "false":
        raise ValueError(f"{name}: job must propagate failure")
    for step in job["steps"]:
        label = step.get("name", step.get("uses", name))
        if step.get("shell", "bash") != "bash":
            raise ValueError(f"{label}: unexpected step shell")
        if step.get("continue-on-error", "false") != "false":
            raise ValueError(f"{label}: failure cannot be ignored")
        if ("uses" in step) == ("run" in step):
            raise ValueError(f"{label}: expected a single command or action")


def check_steps(root, text):
    document = parse(text)
    check_execution(document, "harness")
    job = document["jobs"]["harness"]
    if job["name"] != "harness" or job["defaults"]["run"]["working-directory"] != "apps/desktop":
        raise ValueError("Check the harness name and desktop directory")
    if job.get("if"):
        raise ValueError("The required job must propagate failures")
    steps = job["steps"]
    lines = text.splitlines()
    warrants = set()
    for index, step in enumerate(steps):
        command = step.get("run", step.get("uses"))
        name = step.get("name", command)
        if index >= len(HARNESS) or command != HARNESS[index].command:
            expected = HARNESS[index].command if index < len(HARNESS) else "end of harness"
            raise ValueError(f"Unexpected check {name}, expected {expected}")
        rule = HARNESS[index]
        position = step["__line"] - 1
        found = re.fullmatch(r"      # Warrant: (\S+) — (\S.*)", lines[position])
        if not found or len(found[2].split()) < 4:
            raise ValueError(f"{name}: missing specific one-line warrant")
        warrants.add(position)
        try:
            resolve(root, found[1])
        except (ValueError, OSError) as exc:
            raise ValueError(f"{name}: {exc}") from exc
        if found[1] != rule.warrant:
            raise ValueError(f"{name}: expected {rule.warrant}, found {found[1]}")
        condition = f"steps.changes.outputs.{rule.route} == 'true'" if rule.route else ""
        if step.get("if", "") != condition or step.get("working-directory", "") != rule.directory:
            raise ValueError(f"{name}: wrong route or working directory")
    if len(steps) < len(HARNESS):
        raise ValueError(f"Missing required check {HARNESS[len(steps)].command}")
    if warrants != {i for i, line in enumerate(lines) if line.strip().startswith("# Warrant:")}:
        raise ValueError("Unexpected or duplicate step warrant")
    if steps[0]["with"].get("fetch-depth") != "0" or steps[0]["with"].get("persist-credentials") != "false":
        raise ValueError("Check checkout history and credential persistence")
    if steps[1].get("id") != "changes":
        raise ValueError("Missing routing outputs")
    if steps[1].get("env", {}).get("GITHUB_BASE_SHA") != "${{ github.event.pull_request.base.sha }}":
        raise ValueError("Missing PR comparison input")
    for step in steps:
        if step.get("run", "").startswith("python3 tools/harness.py"):
            if step.get("env", {}).get("VERIFIED_HEAD") != "${{ steps.changes.outputs.head }}":
                raise ValueError(f"{step['name']}: missing checked revision")
            if step["run"].endswith(" coverage") and step["env"].get("VERIFIED_BASE") != "${{ steps.changes.outputs.base }}":
                raise ValueError("Missing coverage comparison base")
    return document


def check_main(checks, nightly):
    triggers = checks["on"]
    push = triggers.get("push", {})
    if set(push) != {"__line", "branches"} or push["branches"] != ["main"]:
        raise ValueError("Every main push must run checks")
    changes = triggers["pull_request"]
    if set(changes) != {"__line", "types"} or not {"opened", "synchronize", "reopened", "edited"} <= set(changes["types"]):
        raise ValueError("Missing PR checks")
    schedule = nightly["on"].get("schedule", [])
    if (len(schedule) != 1 or not re.fullmatch(r"[0-5]?\d (?:[01]?\d|2[0-3]) \* \* \*", schedule[0].get("cron", ""))
            or "workflow_dispatch" not in nightly["on"]):
        raise ValueError("Missing nightly schedule or manual dispatch")
    check_execution(nightly, "nightly")
    job = nightly["jobs"]["nightly"]
    steps = job["steps"]
    if job["defaults"]["run"].get("working-directory") != "apps/desktop":
        raise ValueError("Nightly must use the desktop directory")
    gate = [step for step in steps if step.get("id") == "gate"]
    if (len(gate) != 1 or gate[0].get("run") != "node .github/scripts/nightly-should-run.mjs" or
            gate[0].get("if") or gate[0].get("working-directory") != "." or
            job.get("outputs", {}).get("head_sha") != "${{ steps.gate.outputs.head_sha }}"):
        raise ValueError("Missing scheduled run decision")
    required = ["npm ci", "npm run typecheck", "npm test", "npm run build", "cargo test --locked",
                "python3 tools/harness.py controls"]
    if job.get("if"):
        raise ValueError("Nightly must propagate failures")
    selected = "steps.gate.outputs.run == 'true'"
    for command in required:
        matching = [step for step in steps if step.get("run") == command]
        directory = {"cargo test --locked": "apps/desktop/src-tauri", "python3 tools/harness.py controls": "."}
        if (len(matching) != 1 or matching[0].get("if") != selected
                or matching[0].get("working-directory", "") != directory.get(command, "")):
            raise ValueError(f"Missing or optional full-suite command: {command}")
    target = "${{ steps.gate.outputs.head_sha }}"
    if not any(s.get("uses") == "actions/checkout@v4" and s.get("with", {}).get("ref") == target
               and s.get("if") == selected for s in steps):
        raise ValueError("Missing checkout of selected nightly revision")
    marker = steps[-1]
    if (marker.get("name") != "Tested commit " + target or marker.get("env", {}).get("VERIFIED_HEAD") != target or
            marker.get("if") != selected or marker.get("working-directory") != "." or
            marker.get("run", "").splitlines()[:1] != ['test "$(git rev-parse HEAD)" = "$VERIFIED_HEAD"']):
        raise ValueError("Nightly must verify the tested commit before recording success")
    for doc, name, needs in ((checks, "report-main-failure", "harness"), (nightly, "report-failure", "nightly")):
        check_execution(doc, name)
        report = doc["jobs"][name]
        condition = ("always() && github.ref == 'refs/heads/main' && "
                     f"(needs.{needs}.result == 'failure' || needs.{needs}.result == 'cancelled')")
        if (report.get("needs") != needs or report.get("permissions", {}).get("issues") != "write" or
                report.get("if") != condition or
                len(report["steps"]) != 1 or report["steps"][0].get("if")):
            raise ValueError(f"Check {name} referral")
        if "nightly" not in report["steps"][0]["run"] or "gh issue" not in report["steps"][0]["run"]:
            raise ValueError(f"Missing {name} issue target")
        for permissions in (doc["permissions"], doc["jobs"][needs]["permissions"]):
            if any(value != "read" for key, value in permissions.items() if key != "__line"):
                raise ValueError(f"Unexpected {needs} permissions")


def landing_plan(checks, nightly, *, armed=(), open_reports=(), reviewed_reports=(), overlap_order=(),
                 interruptions=None, investigating=False):
    """Rehearse holds. A diagnosed interruption maps to exposed PRs including dependents, or None if unknown."""
    states = {"checks": checks, "nightly": nightly}
    failures = {name for name, state in states.items()
                if state in ("failure", "cancelled", "timed_out", "action_required", "startup_failure")}
    later = {candidate for earlier, candidate in overlap_order if earlier != candidate}
    unread = set(open_reports) - set(reviewed_reports)
    hold_all = investigating
    held = set(later)
    for name in failures | set(interruptions or {}):
        exposed = (interruptions or {}).get(name)
        if exposed is None:
            hold_all = True
        else:
            held.update(exposed)
    settled = all(state == "success" or name in failures for name, state in states.items())
    return {"reports": sorted(failures), "disarm": sorted(armed if hold_all else held.intersection(armed)),
            "repair_only": hold_all, "keep_unarmed": sorted(held),
            "ready": not unread and settled and not hold_all}


def main():
    document = check_steps(ROOT, (ROOT / WORKFLOW).read_text())
    check_main(document, parse((ROOT / NIGHTLY).read_text()))
    print(f"Resolved {len(document['jobs']['harness']['steps'])} harness warrants")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError) as exc:
        sys.exit(f"Workflow check failed: {exc}")
