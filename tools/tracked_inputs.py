"""Run the layout and documented input checks that need no installed packages."""

import json
import sys
from pathlib import Path

from check_structure import ROOT, WEB, HOST, WORK, inventory, live_dependencies, output, require
from check_workflows import parse, resolve


def check_workflow_links(root, structure):
    """Keep the corrected selection and request evidence distinct when the Library is external."""
    expected = {
        "DEL-03-02": [("DEL-01-06", "AC-003")],
        "DEL-03-04": [("DEL-01-06", "AC-002"), ("DEL-01-06", "AC-003")],
        "DEL-01-06": [("external:Engine", "IF-09"), ("external:Engine", "IF-12")],
    }
    for consumer, links in expected.items():
        path = root / "execution" / ("PKG-" + consumer[4:6]) / consumer / "deliverable.yaml"
        declaration = parse(path.read_text())
        require(declaration.get("id") == consumer, f"Wrong consumer in {path.name}: expected {consumer}")
        for provider, ref in links:
            if ref.startswith("IF-"):
                location = "execution/PRODUCT_STRUCTURE.md"
                require(structure.count("| " + ref + " | MOD-04 |") == 1, f"Check Engine interface {ref}")
            else:
                location = f"execution/PKG-{provider[4:6]}/{provider}/ScopeOfWork.md"
                resolve(root, provider + "/" + ref)
            matches = [need for need in declaration["needs"] if need.get("from") == provider and
                       need.get("evidence") == location + "::" + ref and need.get("condition", "").strip()]
            require(len(matches) == 1, f"{consumer} needs one workflow link to {provider} {ref}")


def check_inputs(root: Path):
    tracked = output(root, "git", "ls-files", "-z").split("\0")
    owners = inventory(filter(None, tracked))
    structure = (root / "execution/PRODUCT_STRUCTURE.md").read_text()
    graph = live_dependencies(structure)
    live = structure.split("## Interface Register\n", 1)[-1].split("\n## ", 1)[0]
    for contract, provider, entry in [
        ("IF-14", WORK, "work/src/index.ts"),
        ("IF-15", WEB, "src/agent.ts"),
        ("IF-17", WEB, "src/study/Contribution.tsx"),
    ]:
        rows = [line for line in live.splitlines() if line.startswith(f"| {contract} | {provider} |")]
        require(len(rows) == 1 and f"| {entry} | free | exists |" in rows[0]
                and owners.get("apps/desktop/" + entry) == provider,
                f"Reconcile {contract} with its tracked entry")
    check_workflow_links(root, structure)
    require(graph[WEB] == {"MOD-02", "MOD-03", "MOD-04", "MOD-05"}, "Unexpected desktop providers")
    require(graph[HOST] == {"MOD-01", "MOD-02", "MOD-03", "MOD-04", WEB}, "Unexpected native providers")
    guide = (root / "apps/desktop/README.md").read_text()
    notices = (root / "THIRD_PARTY_NOTICES.md").read_text()
    codex = json.loads((root / "apps/desktop/codex.json").read_text())
    library = json.loads((root / "apps/desktop/library.json").read_text())
    for required in (codex["version"], codex["archive"]["name"], library["archive"]["name"],
                     "licenses/codex/", "npm run check-bundle", "CHIRALITY_WORKFLOW_ROOTS"):
        require(required in guide, f"Check desktop guide against the selected inputs: {required}")
    for required in ("apps/desktop/README.md", "licenses/codex/", "IBM Plex", "Codex"):
        require(required in notices, f"Check release notices for {required}")
    entry = (root / "AGENTS.md").read_text()
    require('`<query>` is `PYTHONPATH="$LIBRARY_ROOT" python3 -P -m tools.deliverables --project .`, '
            'run from the App repository root' in entry,
            "Reconcile the project query with the selected checkout")
    require("All seven" in entry and "No exception for ordinary changes is active." in entry,
            "Reconcile independent review with the project instructions")
    return len(owners)


if __name__ == "__main__":
    try:
        print(f"Checked {check_inputs(ROOT)} tracked paths, project entry and release references")
    except (ValueError, OSError, KeyError, IndexError, TypeError, AttributeError) as error:
        sys.exit(f"Input check failed: {error}")
