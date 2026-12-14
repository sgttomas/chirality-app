"""Routine native configuration and witness comparisons, separate from the Mac launch."""

import copy
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import native_window as witness


class NativeWindow(unittest.TestCase):
    def setUp(self):
        self.host = (witness.NATIVE / "src/lib.rs").read_text()
        self.grants = witness.read(witness.NATIVE / "capabilities/default.json")
        self.config = witness.read(witness.NATIVE / "tauri.conf.json")
        self.overlay = witness.read(witness.NATIVE / "tauri.release.conf.json")

    def test_registration(self):
        observed = witness.verify_host()
        self.assertEqual(len(observed["registered"]), 19)
        self.assertIn("read_workflow", observed["registered"])
        for old, new in [
            (".plugin(tauri_plugin_dialog::init())", ""),
            (".plugin(tauri_plugin_notification::init())", ""),
            (".plugin(tauri_plugin_opener::init())", ""),
            ("commands(|_| false)", "commands(other_handler)"),
            ("tools: None", "tools: Some(operations)"),
            ("app.path().app_data_dir()?", "other_directory"),
        ]:
            with self.subTest(removed=old), self.assertRaises(ValueError):
                witness.check_registration(self.host.replace(old, new), self.grants, self.config, self.overlay)
        without_start = self.host.split("pub fn run() {")[0] + "pub fn run() {\n}\n"
        with self.assertRaisesRegex(ValueError, "startup"):
            witness.check_registration(without_start, self.grants, self.config, self.overlay)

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
