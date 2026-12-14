"""Routine native configuration and witness comparisons, separate from the Mac launch."""

import copy
import json
import os
from pathlib import Path
import queue
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

import conversation_upgrade as upgrade
import native_window as witness


class NativeWindow(unittest.TestCase):
    def setUp(self):
        self.host = (witness.NATIVE / "src/lib.rs").read_text()
        self.grants = witness.read(witness.NATIVE / "capabilities/default.json")
        self.config = witness.read(witness.NATIVE / "tauri.conf.json")
        self.overlay = witness.read(witness.NATIVE / "tauri.release.conf.json")

    def test_registration(self):
        observed = witness.verify_host()
        self.assertEqual(len(observed["registered"]), 27)
        self.assertIn("read_workflow", observed["registered"])
        self.assertIn("install_harness", observed["registered"])
        for old, new in [
            (".plugin(tauri_plugin_dialog::init())", ""),
            (".plugin(tauri_plugin_notification::init())", ""),
            (".plugin(tauri_plugin_opener::init())", ""),
            ("commands(|_| false)", "commands(other_handler)"),
            ("tools: None", "tools: Some(operations)"),
            ("external: Vec::new()", "external: servers"),
            ("CHIRALITY_HARNESSES_DIR", "UNSELECTED"),
            ("app.path().app_data_dir()?", "other_directory"),
        ]:
            with self.subTest(removed=old), self.assertRaises(ValueError):
                witness.check_registration(self.host.replace(old, new), self.grants, self.config, self.overlay)
        without_start = self.host.split("pub fn run() {")[0] + "pub fn run() {\n}\n"
        with self.assertRaisesRegex(ValueError, "startup"):
            witness.check_registration(without_start, self.grants, self.config, self.overlay)

    def test_upgrade_rejects_a_relocated_app_before_launching_suppliers(self):
        # Give the comparison committed inputs on both sides without needing full CI history.
        files = {
            "src/lib.rs": self.host,
            "capabilities/default.json": json.dumps(self.grants),
            "tauri.conf.json": json.dumps(self.config),
            "tauri.release.conf.json": json.dumps(self.overlay),
        }
        for path, before, after, reason in [
            ("src/lib.rs", "app_data_dir()?", 'app_data_dir()?.join("relocated")', "app_data_dir"),
            ("src/lib.rs", "CHIRALITY_STATE_DIR", "NEW_STATE_DIR", "CHIRALITY_STATE_DIR"),
            ("src/lib.rs", "CHIRALITY_CODEX_BIN", "CHIRALITY_AGY_BIN", "CHIRALITY_CODEX_BIN"),
            ("tauri.conf.json", self.config["identifier"], "app.development.relocated", "identifiers"),
            ("tauri.release.conf.json", self.overlay["identifier"], "app.release.relocated", "identifiers"),
        ]:
            def read(root, command, *args):
                if command == "merge-base":
                    return ""
                self.assertEqual(command, "show")
                ref, name = args[0].split(":apps/desktop/src-tauri/")
                original = files[name]
                return original.replace(before, after) if ref == "candidate" and name == path else original
            with (self.subTest(item=before), patch.object(upgrade, "clean_head", return_value="candidate"),
                  patch.object(upgrade, "commit", side_effect=lambda root, ref: ref),
                  patch.object(upgrade, "git", side_effect=read), patch.object(upgrade, "client") as build):
                with self.assertRaisesRegex(ValueError, reason):
                    upgrade.run(["earlier"])
                build.assert_not_called()

    def test_managed_install_and_independent_harnesses(self):
        for case in [*witness.HARNESSES, "empty", "missing"]:
            state = {"empty": "notInstalled", "missing": "failed"}.get(case, "ready")
            keys = ["codex", "antigravity", "claudeCode"]
            installs = {key: "notInstalled" for key in keys}
            managed = {key: True for key in keys}
            if case != "empty":
                key = "codex" if case == "missing" else case
                installs[key], managed[key] = state, False
            event = {"visible": True, "connection": state, "enabled": state == "ready", "version": "test",
                     "failureVisible": state == "failed", "installs": installs, "managed": managed}
            witness.check_connection(event, case, "test")
            for field in event:
                if field == "version" and case not in keys:
                    continue
                with self.subTest(case=case, field=field), self.assertRaises(ValueError):
                    witness.check_connection({**event, field: "other"}, case, "test")

    def test_generated_engine_grants(self):
        with TemporaryDirectory() as tmp:
            directory = Path(tmp)
            actual = witness.NATIVE / "permissions/engine.toml"
            copy = directory / "engine.toml"
            copy.write_bytes(actual.read_bytes())
            witness.check_permissions(directory, actual)
            (directory / "additional.toml").touch()
            with self.assertRaises(ValueError):
                witness.check_permissions(directory, actual)
            (directory / "additional.toml").unlink()
            copy.write_text(actual.read_text().replace("engine:answer", "engine:other"))
            with self.assertRaises(ValueError):
                witness.check_permissions(directory, actual)

    def test_effective_grants(self):
        for change in ("window", "plugin", "url", "overlay", "security"):
            config, cap, overlay = copy.deepcopy((self.config, self.grants, self.overlay))
            if change == "window":
                cap["windows"].append("other")
            elif change == "plugin":
                cap["permissions"].append("opener:allow-open-path")
            elif change == "url":
                cap["permissions"][-1]["allow"].append({"url": "file://*"})
            elif change == "overlay":
                overlay["app"] = {"security": {"capabilities": []}}
            else:
                config["app"]["security"]["capabilities"] = []
            with self.subTest(change=change), self.assertRaises(ValueError):
                witness.check_registration(self.host, cap, config, overlay)

    def test_window_and_homes(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            home = root / "home"
            resources = root / "resources"
            environment = witness.credential_free(home)
            self.assertEqual(environment["HOME"], str(home))
            self.assertEqual(environment["CODEX_HOME"], str(home / "codex-home"))
            self.assertEqual(environment["CFFIXED_USER_HOME"], str(home))
            observed = {"visible": True, "label": "main", "width": 1440, "height": 900,
                        "identifier": self.config["identifier"], "version": self.config["version"],
                        "name": self.config["productName"], "resources": str(resources),
                        "data": str(home / "Library/Application Support" / self.config["identifier"])}
            witness.check_window(observed, self.config, home, resources)
            for key, value in (("visible", False), ("width", 0), ("height", 0), ("label", "other"),
                               ("identifier", self.overlay["identifier"]), ("data", str(root)),
                               ("resources", str(home)), ("version", "other")):
                with self.subTest(key=key), self.assertRaises(ValueError):
                    witness.check_window({**observed, key: value}, self.config, home, resources)

    def test_leftover_child_is_a_failure(self):
        witness.check_shutdown([])
        with self.assertRaisesRegex(ValueError, "survived host exit"):
            witness.check_shutdown([os.getpid()])

    def test_both_edits_and_absence_of_effects(self):
        for event in [
            {"stage": "before", "first": "challenge", "second": "Companion", "fresh": True},
            {"stage": "after", "first": "challenge", "second": "Companion revised", "unchanged": True},
            {"stage": "idle", "threads": 0, "projects": 0, "requests": 0},
        ]:
            witness.check_work(event, "challenge")
            for key in event.keys() - {"stage"}:
                with self.subTest(stage=event["stage"], key=key), self.assertRaises(ValueError):
                    witness.check_work({**event, key: "different"}, "challenge")

    def test_timeout_names_the_last_operation_and_progress_does_not_grant_readiness(self):
        messages = queue.Queue()
        response = queue.Queue()
        messages.put(({"stage": "progress", "operation": "workflow discovery"}, response))
        host = Mock()
        host.poll.return_value = None
        with patch.object(witness.time, "monotonic", side_effect=[0, 2, 3, 31]):
            with self.assertRaisesRegex(ValueError, "Timed out waiting for .*window.* during workflow discovery"):
                witness.observe(host, None, messages, self.config, None, None, "codex", False, None, "0", 30, None, False)
        self.assertEqual(response.get_nowait(), {})

    def test_diagnostic_survives_only_in_private_scratch(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            with TemporaryDirectory(dir=root) as launch:
                log = Path(launch) / "host.log"
                log.write_text("test diagnostic")
                saved = witness.preserve_failure(log, root)
            self.assertEqual(saved.read_text(), "test diagnostic")
            self.assertEqual(saved.parent.stat().st_mode & 0o077, 0)

    def test_each_identity_reopens_its_own_project(self):
        for own, other in (("/release", "/dev"), ("/dev", "/release")):
            for reopen in (False, True):
                event = {"before": [own] if reopen else [], "after": [own]}
                witness.check_projects(event, Path(own), reopen)
                for wrong in ([], [own], [other], [own, other]):
                    for field in ("before", "after"):
                        if wrong != event[field]:
                            with self.subTest(field=field, wrong=wrong, own=own), self.assertRaises(ValueError):
                                witness.check_projects({**event, field: wrong}, Path(own), reopen)


if __name__ == "__main__":
    unittest.main()
