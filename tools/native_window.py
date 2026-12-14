"""Observe the real desktop in disposable homes using its local development webview."""

from __future__ import annotations

import argparse
import contextlib
import ctypes
from hashlib import sha256
import html
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import platform
import queue
import secrets
import shutil
import signal
import subprocess
import sys
from tempfile import TemporaryDirectory, mkdtemp
import threading
import time
from urllib.parse import urlsplit

from changes import clean_head
from check_structure import ROOT, DESKTOP, NATIVE, require
from engine_commands import check_commands
from engine_pins import read_desktop
from verify_engine import cargo_checkout


def read(path):
    return json.loads(path.read_text())


def check_registration(source, capability, config, overlay):
    expected = [
        "core:default", "allow-engine", "dialog:allow-open", "notification:allow-is-permission-granted",
        "notification:allow-request-permission", "notification:allow-notify",
        {"identifier": "opener:allow-open-url", "allow": [{"url": "https://*"}, {"url": "http://*"}]},
    ]
    require({k: v for k, v in capability.items() if k != "$schema"} == {
        "identifier": "default", "windows": ["main"], "permissions": expected,
    }, "Reconcile effective main window grants")
    require("capabilities" not in config["app"]["security"] and set(overlay) == {"productName", "identifier", "version"},
            "Reconcile capability or release overrides")
    require(len(config["app"]["windows"]) == 1 and config["app"]["windows"][0].get("label", "main") == "main",
            "Unexpected native window selection")
    body = source.split("pub fn run() {", 1)
    require(len(body) == 2, "Missing native startup")
    builder = "".join(body[1].split("\n}", 1)[0].split())
    require(builder == 'tauri::Builder::default().plugin(chirality_engine_tauri::plugin(config))'
            '.invoke_handler(chirality_engine_tauri::commands(|_|false))'
            '.plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_notification::init())'
            '.plugin(tauri_plugin_opener::init()).run(tauri::generate_context!()).expect("theappstarts");',
            "Reconcile native startup, plugins and the registered Engine commands")
    setup = source.split("#[cfg(test)]", 1)[0]
    for field in ["tools: None,", "external: Vec::new(),", "None => app.path().app_data_dir()?,",
                  "config_from(app, app.path().resource_dir(), |name| std::env::var_os(name))", "harnesses: harnesses_from(get),",
                  'let state_dir = match non_empty_path(&get, "CHIRALITY_STATE_DIR") {',
                  'managed_dir: non_empty_path(&get, "CHIRALITY_HARNESSES_DIR"),',
                  '(Harness::Codex, "CHIRALITY_CODEX_BIN"),', '(Harness::ClaudeCode, "CHIRALITY_CLAUDE_BIN"),',
                  '(Harness::Antigravity, "CHIRALITY_AGY_BIN"),',
                  'None => library(&resources?.join("library")),']:
        require(setup.count(field) == 1, f"Review native Engine configuration for {field}")


def check_permissions(directory, adapter):
    acl = directory / "engine.toml"
    require(list(directory.iterdir()) == [acl] and not acl.is_symlink()
            and acl.read_bytes() == adapter.read_bytes(), "Reconcile the Engine permission set")


def verify_host():
    identity = read_desktop(DESKTOP)
    engine = cargo_checkout(DESKTOP, identity)
    operations = check_commands(engine, DESKTOP / "node_modules/@chirality/engine-ui")
    check_permissions(NATIVE / "permissions", engine / "crates/tauri/permissions/engine.toml")
    require(len(operations) == 27, "Recheck the selected command set")
    allowed = NATIVE / "capabilities/default.json"
    require(list(allowed.parent.iterdir()) == [allowed], "Reconcile additional capability files")
    check_registration((NATIVE / "src/lib.rs").read_text(), read(allowed), read(NATIVE / "tauri.conf.json"),
                       read(NATIVE / "tauri.release.conf.json"))
    return {"engine": identity["revision"], "registered": operations}


def output(*args, cwd=ROOT, env=None):
    return subprocess.check_output(args, cwd=cwd, env=env, text=True).strip()


def credential_free(home):
    codex = home / "codex-home"
    if not codex.exists():
        codex.mkdir(parents=True)
        (codex / "config.toml").write_text("[analytics]\nenabled = false\n")
    return {"HOME": str(home), "CFFIXED_USER_HOME": str(home), "CODEX_HOME": str(codex),
            "CLAUDE_CONFIG_DIR": str(home / "claude"), "GEMINI_CLI_HOME": str(home),
            "DISABLE_AUTOUPDATER": "1", "TMPDIR": str(home), "PATH": "/usr/bin:/bin:/usr/sbin:/sbin",
            "HTTP_PROXY": "http://127.0.0.1:9", "HTTPS_PROXY": "http://127.0.0.1:9",
            "NO_PROXY": "localhost,127.0.0.1"}


def compile_observer():
    code = """
import {build} from "vite";
const result = await build({
  configFile: false, logLevel: "error", publicDir: false,
  build: {lib:{entry:"scripts/observe-window.mjs", formats:["es"]}, write:false}
});
const [entry] = result[0].output;
if (entry.type !== "chunk" || entry.imports.length) throw Error("Incomplete native observation script");
process.stdout.write(entry.code);
"""
    return output("node", "--input-type=module", "-e", code, cwd=DESKTOP).encode()


@contextlib.contextmanager
def pages(dist, script, options, config):
    url = urlsplit(config["build"]["devUrl"])
    require(url.scheme == "http" and url.hostname == "127.0.0.1" and url.port, "Expected a loopback development URL")
    response_path = "/observation/" + options["id"]
    messages = queue.Queue()
    account = html.escape(json.dumps(options))
    observation = f'<meta name="observation" content="{account}"><script src="/observer.js" type="module"></script>'
    index = (dist / "index.html").read_text()
    require(index.count("</head>") == 1, "Unexpected desktop entry")
    inputs = {
        "/": ("text/html", index.replace("</head>", observation + "</head>").encode()),
        "/other.html": ("text/html", ("<!doctype html>" + observation).encode()),
        "/observer.js": ("text/javascript", script),
    }
    for file in (dist / "assets").rglob("*"):
        if file.is_file() and file.resolve().is_relative_to(dist.resolve()):
            inputs["/" + file.relative_to(dist).as_posix()] = (mimetypes.guess_type(file)[0], file.read_bytes())

    class View(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def respond(self, payload, kind):
            self.send_response(200)
            self.send_header("Content-Type", kind or "application/octet-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self):
            entry = inputs.get(urlsplit(self.path).path)
            if entry is None or self.headers.get("Host") != url.netloc:
                return self.send_error(404)
            self.respond(entry[1], entry[0])

        def do_POST(self):
            length = int(self.headers.get("Content-Length", 0))
            if self.path != response_path or self.headers.get("Origin") != f"http://{url.netloc}" or not 0 < length < 32768:
                return self.send_error(400)
            event = json.loads(self.rfile.read(length))
            reply = queue.Queue()
            messages.put((event, reply))
            try:
                self.respond(json.dumps(reply.get(timeout=options["timeout"])).encode(), "application/json")
            except queue.Empty:
                self.send_error(408)

    with ThreadingHTTPServer((url.hostname, url.port), View) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield messages
        finally:
            server.shutdown()
            worker.join()


def check_window(event, config, home, resources):
    require(event["label"] == "main" and event["visible"] is True, "No visible main window")
    require(event["width"] > 0 and event["height"] > 0, "Empty window")
    for key, source in [("identifier", "identifier"), ("name", "productName"), ("version", "version")]:
        require(event[key] == config[source], f"Unexpected {key}: {event[key]}")
    location = home / "Library/Application Support" / config["identifier"]
    require(Path(event["data"]).resolve() == location, "The app data path is not isolated")
    require(Path(event["resources"]).resolve() == resources, "Unexpected resource path")


def check_work(event, challenge):
    if event["stage"] == "before":
        require(event["fresh"] is True and event["first"] == challenge and event["second"] == "Companion",
                "Missing first edit on a fresh profile")
    elif event["stage"] == "after":
        require(event["unchanged"] is True and event["first"] == challenge and event["second"] == "Companion revised",
                "Direct work or settings changed during setup")
    else:
        require(event == {"stage": "idle", "projects": 0, "threads": 0, "requests": 0},
                "Unexpected activity during direct work")


def check_projects(event, project, reopen):
    expected = [str(project)]
    require(event["before"] == (expected if reopen else []), "Unexpected projects at startup for this identity")
    require(event["after"] == expected, "Missing or unrelated project after opening this identity")


HARNESSES = {"codex": "CODEX", "antigravity": "AGY", "claudeCode": "CLAUDE"}


def check_connection(event, case, version):
    expected = {"missing": "failed", "empty": "notInstalled"}.get(case, "ready")
    require(event["connection"] == expected and event["visible"] is True, "Unexpected connection result")
    require(event["enabled"] is (expected == "ready") and event["failureVisible"] is (expected == "failed"),
            "The rendered first-use control disagrees with the supplier")
    chosen = case if case in HARNESSES else "codex"
    states = {key: expected if key == chosen else "notInstalled" for key in HARNESSES}
    require(event["installs"] == states, "Unexpected harness availability")
    managed = {key: case == "empty" or key != chosen for key in HARNESSES}
    require(event["managed"] == managed, "Unexpected managed harness")
    if expected == "ready":
        require(event["version"] == version, "Unexpected supplier version")


def observe(process, inspector, messages, config, home, resources, case, other, workflow_root, version, timeout,
            project, reopen, study=False):
    challenge = secrets.token_hex(16)
    stages = ["window", "responsive", "grants"]
    stages.extend(["before", "connected", "after"] if study else ["connected"])
    if study:
        stages.append("idle")
    waiting_for_other = other
    began = time.monotonic()
    deadline = began + timeout
    operation = "main window"
    milestones = {}
    while stages or waiting_for_other:
        require(process.poll() is None, f"Host exited before readiness ({process.returncode})")
        require(time.monotonic() < deadline, f"Timed out waiting for {stages or ['other']} during {operation}")
        try:
            event, response = messages.get(timeout=0.1)
        except queue.Empty:
            continue
        reply = {}
        try:
            stage = event["stage"]
            if stage == "error":
                raise ValueError(f"Observation failed during {operation}: " + event["reason"])
            if stage == "progress":
                operation = event["operation"]
                require(operation in {"first frame", "supplier snapshot", "visible connection result",
                                      "first study edit", "return to the scratchpad",
                                      "initial project list", "project selection", "workflow discovery",
                                      "final frame", "first-use control"}, "Unknown observation operation")
                milestones[operation] = round(time.monotonic() - began, 3)
                continue
            if stage == "other" and waiting_for_other:
                require(event["denied"] is True, "Other window gained access")
                waiting_for_other = False
                continue
            require(stages and stage == stages.pop(0), f"Unexpected stage {stage}")
            if stage == "window":
                check_window(event, config, home, resources)
                reply["challenge"] = challenge
                reply["remainingMs"] = int(1000 * (deadline - time.monotonic()))
            elif stage == "responsive":
                require(event["received"] == challenge and event["visible"] is True, "Webview challenge failed")
                require(event["rendered"] is True, "Blank desktop webview")
            elif stage == "grants":
                require(event["permission"] is True and event["destination"] is True, "Unexpected permission")
            elif stage in {"before", "after", "idle"}:
                check_work(event, challenge)
            elif stage == "connected":
                check_connection(event, case, version)
                if case == "codex" and not study:
                    check_projects(event, project, reopen)
                    require(event["roots"] == [str(workflow_root)], "Unexpected workflow roots")
                    expected = sorted(p.parent.name for p in workflow_root.glob("*/WORKFLOW.md"))
                    require("software-prd" in expected and sorted(event["methods"]) == expected,
                            "The native workflow list differs from the active root")
                require(subprocess.run([inspector, str(process.pid), "visible"]).returncode == 0,
                        "macOS did not report the host's own on-screen window")
        finally:
            response.put(reply)
    return {**milestones, "ready": round(time.monotonic() - began, 3)}


def preserve_failure(log, directory=None):
    scratch = Path(mkdtemp(prefix="chirality-window-failure-", dir=directory))
    return shutil.copyfile(log, scratch / "host.log")


def children(pid):
    result = subprocess.run(["pgrep", "-P", str(pid)], capture_output=True, text=True)
    require(result.returncode in (0, 1), "Unable to identify child processes")
    return [int(item) for item in result.stdout.split()]


def process_binary(pid):
    path = ctypes.create_string_buffer(4096)
    result = ctypes.CDLL("/usr/lib/libproc.dylib").proc_pidpath(pid, path, len(path))
    require(result > 0, "Cannot observe the supplier executable")
    return Path(os.fsdecode(path.value))


def present(pid):
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False


def check_shutdown(pids):
    require(not any(present(pid) for pid in pids), "A supplier process survived host exit")


def launch(binary, inspector, script, directory, config, resources, *, case, other, override, timeout,
           dist=DESKTOP / "dist", shared_home=None, previous=None, diagnostic=True, study=False):
    directory.mkdir(parents=True)
    home = shared_home or directory / "home"
    project = previous or directory / "input"
    if previous is None:
        project.mkdir()
    else:
        require(project.is_dir() and home.is_dir(), "Missing prior project or home")
    untouched = project / "account.txt"
    if study:
        untouched.write_text("Unshared project material")
    env = credential_free(home)
    tag = read(DESKTOP / "library.json")["tag"]
    workflows = resources / "library" / tag / "workflows"
    version = None
    if case in HARNESSES:
        key = HARNESSES[case]
        variable = "CHIRALITY_TEST_" + key
        supplier = Path(os.environ.get(variable, ""))
        require(supplier.is_absolute() and supplier.is_file(), f"Set {variable} to an approved executable")
        supplier = supplier.resolve()
        env[f"CHIRALITY_{key}_BIN"] = str(supplier)
        version = output(supplier, "--version", cwd=directory, env=env)
        version = version.removeprefix("codex-cli ").split()[0]
    elif case == "missing":
        env["CHIRALITY_CODEX_BIN"] = str(directory / "absent")
    else:
        require(case == "empty", "Unknown native case")
    if override:
        env["CHIRALITY_HARNESSES_DIR"] = str(directory / "managed")
        env["CHIRALITY_STATE_DIR"] = str(directory / "state")
        overridden = directory / "alternate"
        shutil.copytree(workflows / "software-prd", overridden / "software-prd")
        env["CHIRALITY_WORKFLOW_ROOTS"] = str(overridden)
        workflows = overridden
    options = {"project": str(project), "absent": str(directory / "absent"), "id": secrets.token_hex(16),
               "case": case, "reopen": previous is not None, "timeout": timeout, "study": study}
    with pages(dist, script, options, config) as messages:
        with (directory / "host.log").open("w") as log:
            process = subprocess.Popen([binary], env=env, cwd=directory, start_new_session=True,
                                       stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT)
            try:
                times = observe(process, inspector, messages, config, home, resources, case, other, workflows,
                                version, timeout, project, previous is not None, study)
                pids = children(process.pid)
                running = case == "codex" and not study
                require(len(pids) == int(running), "Unexpected supplier process population")
                if running:
                    require(process_binary(pids[0]) == supplier, "Unexpected supplier entrypoint")
                status = subprocess.run([inspector, str(process.pid), "close"])
                require(status.returncode == 0 and process.wait(timeout=20) == 0, "Host did not exit cleanly")
                check_shutdown(pids)
            except Exception as failure:
                if diagnostic:
                    saved = preserve_failure(directory / "host.log")
                    failure.add_note(f'Private host log for {config["identifier"]} at {saved}')
                raise
            finally:
                if process.poll() is None:
                    subprocess.run([inspector, str(process.pid), "close"], check=False)
                    try:
                        process.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        os.killpg(process.pid, signal.SIGKILL)
                        process.wait(timeout=10)
    if study:
        require(list(project.iterdir()) == [untouched] and untouched.read_text() == "Unshared project material",
                "Unshared project changed")
    if shared_home:
        require((home / "Library/Application Support" / config["identifier"]).is_dir(),
                "Missing application data directory for this identity")
    if override:
        require((directory / "state").is_dir(), "Missing overridden project state")
    return {"identity": config["identifier"], "case": case, "version": version,
            "profile": ("reopened" if previous else "first use") if shared_home else "isolated",
            "frontend": "study" if study else "ordinary", "edited_before_and_after": study,
            "roots": "no project" if study else ("override" if override else "default") if case == "codex" else "not reached",
            "other_window": other, "shutdown": "clean", "binary_sha256": sha256(binary.read_bytes()).hexdigest(),
            "elapsed_seconds": times}


def build(cargo_target, config, extra_window, native=NATIVE):
    env = {**os.environ, "CARGO_TARGET_DIR": str(cargo_target), "CARGO_NET_OFFLINE": "true"}
    env.pop("TAURI_CONFIG", None)
    if extra_window:
        windows = [*config["app"]["windows"], {"label": "other", "url": "other.html", "visible": False}]
        env["TAURI_CONFIG"] = json.dumps({**read(NATIVE / "tauri.release.conf.json"), "app": {"windows": windows}})
    subprocess.run(["cargo", "build", "--locked", "--offline"], cwd=native, env=env, check=True, stdout=sys.stderr)
    return cargo_target / "debug/chirality-app"


def contrasts(folder, binary, inspector, script, config, resources, timeout):
    def reject(label, reason, command):
        try:
            command()
        except ValueError as error:
            if reason not in str(error):
                raise
            print(json.dumps({"rejected": label, "reason": reason}), flush=True)
            return
        raise ValueError(f"The native witness missed {label}")

    def probe(name, dist):
        launch(binary, inspector, script, folder / name, config, resources, case="missing",
               other=False, override=False, timeout=timeout, dist=dist, diagnostic=False)

    blank = folder / "blank"
    blank.mkdir()
    (blank / "index.html").write_text('<html><head></head><body><div id="root"></div></body></html>')
    reject("blank webview", "Blank desktop webview", lambda: probe("blank-input", blank))
    with subprocess.Popen(["/bin/cat"], stdin=subprocess.PIPE) as child:
        reject("leftover child", "survived host exit", lambda: check_shutdown([child.pid]))
        child.stdin.close()
        child.wait(timeout=5)

    desktop = folder / "no-start"
    native = desktop / "src-tauri"
    shutil.copytree(NATIVE, native, ignore=shutil.ignore_patterns("target", "gen", "library", "codex"))
    for name in ("library.json", "package.json"):
        shutil.copyfile(DESKTOP / name, desktop / name)
    (desktop / "node_modules").symlink_to(DESKTOP / "node_modules", target_is_directory=True)
    source = native / "src/lib.rs"
    before, marker, body = source.read_text().partition("pub fn run() {")
    require(marker and "\n}" in body, "Refresh the omitted-startup comparison")
    source.write_text(before + "pub fn run() {}" + body.split("\n}", 1)[1])
    empty = build(folder / "no-start-target", config, False, native)
    shutil.copy2(empty, binary)
    reject("empty startup", "Host exited before readiness (0)", lambda: probe("empty-input", DESKTOP / "dist"))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--inputs", required=True, type=Path, help="parent of the verified library directory")
    cli.add_argument("--timeout", type=int, default=100)
    cli.add_argument("--study", action="store_true", help="also exercise direct work with and without a supplier")
    cli.add_argument("--all-harnesses", action="store_true", help="also check Claude Code and Antigravity separately in the study")
    cli.add_argument("--contrasts", action="store_true", help="also reject an empty entry, a blank page and an unreaped child")
    args = cli.parse_args()
    require(not args.all_harnesses or args.study, "Use --all-harnesses with --study")
    require(args.timeout > 0, "A positive launch timeout is required")
    require(platform.system() == "Darwin" and platform.machine() == "arm64", "Requires an Apple silicon Mac")
    head = clean_head(ROOT)
    print(json.dumps({"head": head, **verify_host()}), flush=True)
    subprocess.run(["npm", "run", "check:study" if args.study else "build"], cwd=DESKTOP, check=True, stdout=sys.stderr)
    target = Path(os.environ.get("CARGO_TARGET_DIR", NATIVE / "target")).resolve()
    with TemporaryDirectory(prefix="app-window-") as tmp:
        folder = Path(tmp).resolve()
        inspector = folder / "observe"
        subprocess.run(["swiftc", ROOT / "tools/observe_window.swift", "-o", inspector], check=True)
        script = compile_observer()
        resources = folder / "Contents/Resources"
        resources.mkdir(parents=True)
        binary = folder / "Contents/MacOS/chirality-app"
        binary.parent.mkdir()
        subprocess.run(["cp", "-cR", args.inputs / "library", resources / "library"], check=True)
        subprocess.run(["node", "scripts/resource-check.mjs", "--staged", resources], cwd=DESKTOP, check=True)
        config = read(NATIVE / "tauri.conf.json")
        shared = folder / "shared"
        identities = []
        for other in (True, False):
            effective = {**config, **(read(NATIVE / "tauri.release.conf.json") if other else {})}
            shutil.copy2(build(target, config, other), binary)
            for case, override in (("empty", False), ("codex", False), ("codex", True), ("missing", False)):
                print("Launching", effective["identifier"], case,
                      "override" if override else "default", file=sys.stderr, flush=True)
                directory = folder / f"window-{other}-{case}-{override}"
                profile = shared if case == "codex" and not override else None
                result = launch(binary, inspector, script, directory, effective, resources,
                                case=case, other=other, override=override, timeout=args.timeout,
                                shared_home=profile)
                print(json.dumps({"head": head, **result}), flush=True)
                if args.study and not override:
                    result = launch(binary, inspector, script, folder / f"study-{other}-{case}", effective,
                                    resources, case=case, other=other, override=False, timeout=args.timeout,
                                    dist=DESKTOP / "dist-study", study=True)
                    print(json.dumps({"head": head, **result}), flush=True)
                if profile:
                    saved = folder / effective["identifier"]
                    shutil.copy2(binary, saved)
                    identities.append((saved, effective, other, directory / "input"))
            if args.all_harnesses:
                for case in ("claudeCode", "antigravity"):
                    result = launch(binary, inspector, script, folder / f"study-{other}-{case}", effective,
                                    resources, case=case, other=other, override=False, timeout=args.timeout,
                                    dist=DESKTOP / "dist-study", study=True)
                    print(json.dumps({"head": head, **result}), flush=True)
        # Reopen each identity after the other has written to the same Mac home.
        # Only public snapshots establish which project came back.
        require(len(identities) == 2 and identities[0][3] != identities[1][3], "Need distinct projects")
        for saved, effective, other, project in identities:
            shutil.copy2(saved, binary)
            result = launch(binary, inspector, script, folder / f"return-{other}", effective, resources,
                            case="codex", other=other, override=False, timeout=args.timeout,
                            shared_home=shared, previous=project)
            print(json.dumps({"head": head, **result}), flush=True)
        if args.contrasts:
            contrasts(folder, binary, inspector, script, config, resources, args.timeout)
        require(clean_head(ROOT) == head, "The native checkout changed during the exercise")


if __name__ == "__main__":
    main()
