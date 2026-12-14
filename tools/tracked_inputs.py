"""Run the layout and documented input checks that need no installed packages."""

import json
import sys
from pathlib import Path

from check_structure import ROOT, WEB, HOST, inventory, live_dependencies, output, require


def check_inputs(root: Path):
    tracked = output(root, "git", "ls-files", "-z").split("\0")
    owners = inventory(filter(None, tracked))
    graph = live_dependencies((root / "execution/PRODUCT_STRUCTURE.md").read_text())
    require(graph[WEB] == {"MOD-02", "MOD-03", "MOD-04"}, "Unexpected desktop providers")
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
    require('PYTHONPATH="$LIBRARY_ROOT" python3 -P -m tools.deliverables --project .' in entry,
            "Reconcile the project query with the selected checkout")
    require("All seven" in entry and "No exception for ordinary changes is active." in entry,
            "Reconcile independent review with the project instructions")
    return len(owners)


if __name__ == "__main__":
    try:
        print(f"Checked {check_inputs(ROOT)} tracked paths, project entry and release references")
    except (ValueError, OSError, KeyError, IndexError) as error:
        sys.exit(f"Input check failed: {error}")
