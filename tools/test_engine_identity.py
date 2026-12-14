"""Try independently wrong installed sources, command forwarding and generated request types."""

from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unittest

from engine_commands import check_commands
from engine_pins import read_desktop
from verify_engine import APP, cargo_checkout, compare, export_engine, files, ui_sources


class EngineIdentity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name)
        pin = read_desktop(APP)
        cls.cargo = cargo_checkout(APP, pin)
        export_engine(cls.cargo, pin["revision"], cls.root)
        cls.ui = cls.root / "packages/ui"

    def test_installed_files_in_both_directions(self):
        reference = ui_sources(self.ui)
        actual = files(APP / "node_modules/@chirality/engine-ui", skip_dependencies=True)
        compare(reference, actual, "UI")
        native = files(self.root / "crates")
        compare(native, files(self.cargo / "crates"), "native")
        for basis, file in [(reference, "src/engine/bindings/RequestId.ts"),
                            (native, "core/src/api.rs"), (native, "tauri/src/commands.rs")]:
            for label, changed in (
                ("extra", {**basis, "added.ts": b""}),
                ("missing", {path: content for path, content in basis.items() if path != file}),
                ("changed", {**basis, file: basis[file] + b"\n"}),
            ):
                with self.subTest(file=file, case=label), self.assertRaisesRegex(ValueError, label + " \\['"):
                    compare(basis, changed, "sample")

    def test_public_commands(self):
        expected = check_commands(self.root, self.ui)
        self.assertIn("start_thread", expected)
        self.assertIn("answer", expected)
        self.assertEqual(len(expected), 27)
        cases = [
            ("crates/tauri/src/commands.rs", '"start_thread",', '"misroute",', "registrations"),
            ("crates/tauri/src/commands.rs", "        send,", "        other,", "registrations"),
            ("crates/tauri/src/commands.rs", '"engine:sign_in"', '"engine:sign_out"', "handlers"),
            ("crates/tauri/src/commands.rs", "request: RequestId", "request: ThreadId", "signature"),
            ("crates/core/src/engine.rs", "request: &RequestId", "request: &ThreadId", "Engine signature"),
            ("packages/ui/src/engine/commands.ts", '"send",', '"other",', "UI command list"),
            ("packages/ui/src/engine/commands.ts", '"engine:"', '"other:"', "PREFIX"),
            ("packages/ui/src/engine/commands.ts", "request: RequestId", "request: ThreadId", "Client signature"),
            ("packages/ui/src/engine/commands.ts", 't.invoke("sign_in",', 't.invoke("sign_out",', "invokes"),
            ("packages/ui/src/engine/commands.ts", '{ request, answer }', '{ answer, request }', "forwards"),
            ("packages/ui/src/tauri/index.ts", 'enginePrefix + command', 'command', "transport"),
            ("packages/ui/src/tauri/index.ts", 'handler(e.payload)', 'handler(null)', "transport listener"),
            ("packages/ui/src/engine/client.ts", 'last: number;', 'last: string;', "client mark"),
            ("crates/tauri/src/lib.rs", 'pub last: u64,', 'pub last: String,', "native mark"),
        ]
        for file, before, after, error in cases:
            path = self.root / file
            original = path.read_text()
            with self.subTest(file=file, case=before):
                self.assertIn(before, original)
                try:
                    path.write_text(original.replace(before, after, 1))
                    with self.assertRaisesRegex(ValueError, error):
                        check_commands(self.root, self.ui)
                finally:
                    path.write_text(original)
        self.assertEqual(check_commands(self.root, self.ui), expected)

    def test_tauri_argument_keys(self):
        adapter = self.root / "crates/tauri/src/commands.rs"
        engine = self.root / "crates/core/src/engine.rs"
        client = self.ui / "src/engine/commands.ts"
        originals = {p: p.read_text() for p in (adapter, engine, client)}
        try:
            for path, source in originals.items():
                replaced = re.sub(r"\brequest\b", "request_id", source)
                self.assertNotEqual(replaced, source)
                path.write_text(replaced)
            with self.assertRaisesRegex(ValueError, "expected requestId, answer"):
                check_commands(self.root, self.ui)
            client.write_text(re.sub(r"\brequest\b", "requestId", originals[client]))
            self.assertIn("answer", check_commands(self.root, self.ui))
        finally:
            for path, source in originals.items():
                path.write_text(source)


if __name__ == "__main__":
    unittest.main()
