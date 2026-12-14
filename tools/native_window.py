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
        "core:default", "dialog:allow-open", "notification:allow-is-permission-granted",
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
    for field in ["tools: None", "codex_home: None", "state_dir: app.path().app_data_dir()?"]:
        require(source.count(field + ",") == 1, f"Review native Engine configuration for {field.split(':')[0]}")


def verify_host():
    identity = read_desktop(DESKTOP)
    engine = cargo_checkout(DESKTOP, identity)
    operations = check_commands(engine, DESKTOP / "node_modules/@chirality/engine-ui")
    require(len(operations) == 19, "Recheck the selected command set")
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
            "TMPDIR": str(home), "PATH": "/usr/bin:/bin:/usr/sbin:/sbin",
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


def observe(process, inspector, messages, config, home, resources, available, other, workflow_root, version, timeout,
            project, reopen, study=False):
    challenge = secrets.token_hex(16)
    stages = ["window", "responsive", "grants"]
    stages.extend(["before", "connected", "after"] if study else ["connected"])
    if study and available:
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
                require(event["visible"] is True and event["enabled"] is available
                        and event["failureVisible"] is (not available),
                        "The rendered first-use control disagrees with the supplier")
                require(event["connection"] == ("ready" if available else "failed"), "Unexpected connection result")
                if available:
                    require(version in event["version"], "Unexpected supplier version")
                if available and not study:
                    check_projects(event, project, reopen)
                    require(event["roots"] == [str(workflow_root)], "Unexpected workflow roots")
                    require("software-prd" in event["methods"], "No software-prd method")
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


def launch(binary, inspector, script, directory, config, resources, *, available, other, override, timeout,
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
    pin = read(DESKTOP / "codex.json")
    supplier = resources / "codex" / pin["tag"]
    tag = read(DESKTOP / "library.json")["tag"]
    workflows = resources / "library" / tag / "workflows"
    if override:
        alternative = directory / "supplier"
        subprocess.run(["cp", "-cR", supplier, alternative], check=True)
        supplier = alternative
        env["CHIRALITY_CODEX_BIN"] = str(supplier / pin["entrypoint"])
        overridden = directory / "alternate"
        shutil.copytree(workflows / "software-prd", overridden / "software-prd")
        env["CHIRALITY_WORKFLOW_ROOTS"] = str(overridden)
        workflows = overridden
    if not available:
        env["CHIRALITY_CODEX_BIN"] = str(directory / "absent")
    options = {"project": str(project), "absent": str(directory / "absent"), "id": secrets.token_hex(16),
               "reopen": previous is not None, "timeout": timeout, "study": study}
    with pages(dist, script, options, config) as messages:
        with (directory / "host.log").open("w") as log:
            process = subprocess.Popen([binary], env=env, cwd=directory, start_new_session=True,
                                       stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT)
            try:
                times = observe(process, inspector, messages, config, home, resources, available, other, workflows,
                                pin["version"], timeout, project, previous is not None, study)
                pids = children(process.pid)
                require(len(pids) == int(available), "Unexpected supplier process population")
                if available:
                    require(process_binary(pids[0]) == supplier / pin["entrypoint"], "Unexpected supplier entrypoint")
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
    return {"identity": config["identifier"], "supplier": "ready" if available else "unavailable",
            "profile": ("reopened" if previous else "first use") if shared_home else "isolated",
            "frontend": "study" if study else "ordinary", "edited_before_and_after": study,
            "roots": "no project" if study else ("override" if override else "default") if available else "not reachable",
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
        launch(binary, inspector, script, folder / name, config, resources, available=False,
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
    for name in ("library.json", "codex.json", "package.json"):
        shutil.copyfile(DESKTOP / name, desktop / name)
    shutil.copytree(DESKTOP / "licenses", desktop / "licenses")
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
    cli.add_argument("--inputs", required=True, type=Path, help="parent folder of the verified library and codex directories")
    cli.add_argument("--timeout", type=int, default=100)
    cli.add_argument("--study", action="store_true", help="also exercise direct work with and without a supplier")
    cli.add_argument("--contrasts", action="store_true", help="also reject an empty entry, a blank page and an unreaped child")
    args = cli.parse_args()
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
        for name in ("library", "codex"):
            subprocess.run(["cp", "-cR", args.inputs / name, resources / name], check=True)
        subprocess.run(["node", "scripts/resource-check.mjs", "--staged", resources], cwd=DESKTOP, check=True)
        config = read(NATIVE / "tauri.conf.json")
        shared = folder / "shared"
        identities = []
        for other in (True, False):
            effective = {**config, **(read(NATIVE / "tauri.release.conf.json") if other else {})}
            shutil.copy2(build(target, config, other), binary)
            for available, override in ((True, False), (True, True), (False, False)):
                print("Launching", effective["identifier"], "available" if available else "missing",
                      "override" if override else "default", file=sys.stderr, flush=True)
                directory = folder / f"window-{other}-{available}-{override}"
                profile = shared if available and not override else None
                result = launch(binary, inspector, script, directory, effective, resources,
                                available=available, other=other, override=override, timeout=args.timeout,
                                shared_home=profile)
                print(json.dumps({"head": head, **result}), flush=True)
                if args.study and not override:
                    result = launch(binary, inspector, script, folder / f"study-{other}-{available}", effective,
                                    resources, available=available, other=other, override=False, timeout=args.timeout,
                                    dist=DESKTOP / "dist-study", study=True)
                    print(json.dumps({"head": head, **result}), flush=True)
                if profile:
                    saved = folder / effective["identifier"]
                    shutil.copy2(binary, saved)
                    identities.append((saved, effective, other, directory / "input"))
        # Reopen each identity after the other has written to the same Mac home.
        # Only public snapshots establish which project came back.
        require(len(identities) == 2 and identities[0][3] != identities[1][3], "Need distinct projects")
        for saved, effective, other, project in identities:
            shutil.copy2(saved, binary)
            result = launch(binary, inspector, script, folder / f"return-{other}", effective, resources,
                            available=True, other=other, override=False, timeout=args.timeout,
                            shared_home=shared, previous=project)
            print(json.dumps({"head": head, **result}), flush=True)
        if args.contrasts:
            contrasts(folder, binary, inspector, script, config, resources, args.timeout)
        require(clean_head(ROOT) == head, "The native checkout changed during the exercise")


if __name__ == "__main__":
    main()
