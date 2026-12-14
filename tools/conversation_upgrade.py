"""Compare disposable conversations through two App revisions' pinned Engine clients."""

import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
from tempfile import TemporaryDirectory

from changes import clean_head, commit, git
from check_structure import ROOT, require
from engine_pins import FILES, read_desktop
from native_window import check_registration
from workflow_receipt import compile_probe

# The first App main commit with Engine 0.5.0. Keep this even after another release.
BASELINE = "c0ebd5b2f1f8a3080fd00d79a6013a29ae0577e2"


def profile_ids(revision):
    """Check the App bootstrap that a standalone Engine client cannot exercise."""
    def read(path):
        return git(ROOT, "show", f"{revision}:apps/desktop/src-tauri/{path}")
    config = json.loads(read("tauri.conf.json"))
    overlay = json.loads(read("tauri.release.conf.json"))
    source = read("src/lib.rs")
    check_registration(source, json.loads(read("capabilities/default.json")), config, overlay)
    return config["identifier"], overlay["identifier"]


def client(folder, revision):
    # Read only the manifests and locks from the selected commit. Both callers use today's
    # small public API probe. Do not run scripts from the earlier App checkout.
    desktop = folder / "desktop"
    for name in FILES.values():
        path = desktop / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(git(ROOT, "show", f"{revision}:apps/desktop/{name}"))
    pin = read_desktop(desktop)["revision"]
    binary = compile_probe(folder, desktop=desktop, probe="conversation")
    # A shared CARGO_TARGET_DIR would let the next build replace the previous executable.
    return pin, shutil.copy2(binary, folder / "client")


def exercise(earlier, candidate, harnesses):
    with TemporaryDirectory(prefix="app-conversations-") as work:
        command = ["node", ROOT / "tools/conversation_upgrade.mjs", earlier, candidate, *harnesses]
        with subprocess.Popen(command, cwd=work, start_new_session=True,
                              env={"PATH": os.environ["PATH"]}) as process:
            try:
                require(process.wait(timeout=240) == 0, "Conversation comparison failed")
            except (Exception, KeyboardInterrupt):
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                raise


def run(previous):
    head = clean_head(ROOT)
    origins = dict.fromkeys(commit(ROOT, ref) for ref in [BASELINE, *previous])
    for revision in origins:
        require(revision != head, "Choose an earlier App revision, not the candidate")
        git(ROOT, "merge-base", "--is-ancestor", BASELINE, revision)
        git(ROOT, "merge-base", "--is-ancestor", revision, head)
    candidate_ids = profile_ids(head)
    for revision in origins:
        require(profile_ids(revision) == candidate_ids,
                f"App identifiers changed since {revision}. Check the installed upgrade and profile locations.")
    programs = []
    for name in ("CODEX", "CLAUDE", "AGY"):
        key = f"CHIRALITY_TEST_{name}"
        binary = Path(os.environ.get(key, ""))
        require(binary.is_absolute() and binary.is_file() and os.access(binary, os.X_OK),
                f"Set {key} to an approved executable's absolute path")
        programs.append(binary.resolve())
    with TemporaryDirectory(prefix="app-conversation-build-") as work:
        root = Path(work)
        after, candidate = client(root / "candidate", head)
        for revision in origins:
            before, earlier = client(root / revision, revision)
            kind = "same Engine, restart only" if before == after else "Engine upgrade"
            print(f"App {revision} -> {head}\nEngine {before} -> {after} ({kind})", flush=True)
            exercise(earlier, candidate, programs)
    require(clean_head(ROOT) == head, "Source changed during comparison")
    print(f"Verified conversation return through the selected Engine clients at {head}")
    print("Installed App upgrade and supplier version changes require separate examination.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--previous", action="append", required=True, metavar="APP_REVISION",
                     help="also compare from this earlier App commit or tag (repeatable)")
    run(cli.parse_args().previous)
