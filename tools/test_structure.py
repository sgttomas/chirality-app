"""Exercise the present build map, including changes that would require a new map."""

import unittest
from unittest.mock import patch

import check_structure as layout


class Structure(unittest.TestCase):
    def setUp(self):
        self.text = (layout.ROOT / "execution/PRODUCT_STRUCTURE.md").read_text()
        self.files = ["apps/desktop/src/main.tsx", "apps/desktop/src-tauri/src/lib.rs"]

    def test_inventory(self):
        paths = [*self.files, "apps/desktop/src/main.test.tsx", "apps/desktop/src-tauri/build.rs"]
        self.assertEqual(list(layout.inventory(paths).values()), [layout.WEB, layout.HOST, layout.OUTSIDE, layout.OUTSIDE])
        with self.assertRaisesRegex(ValueError, "0 dispositions"):
            layout.inventory([*paths, "apps/desktop/work/choice.ts"])
        with self.assertRaisesRegex(ValueError, "2 dispositions"):
            layout.inventory(paths, lambda path: [*layout.dispositions(path), layout.OUTSIDE])
        with self.assertRaisesRegex(ValueError, "no tracked product inputs"):
            layout.inventory(self.files[:1])

    def test_order(self):
        self.assertNotIn("MOD-05", layout.live_dependencies(self.text))
        for invalid in ("MOD-07", "MOD-05", "MOD-99"):
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, "missing or later"):
                layout.live_dependencies(self.text.replace("| MOD-02, MOD-03, MOD-04 | React", f"| {invalid} | React"))
        with self.assertRaisesRegex(ValueError, "locations"):
            layout.live_dependencies(self.text.replace("src-tauri/src/", "src-tauri/new/"))

    def test_compiler_inputs(self):
        files = [layout.DESKTOP / "node_modules/@chirality/engine-ui/src/index.ts",
                 layout.DESKTOP / "src/main.tsx"]
        owners = layout.inventory([*self.files, "apps/desktop/index.html"])
        with patch.object(layout, "output", return_value="\n".join(map(str, files))):
            layout.check_web(owners)
            with self.assertRaisesRegex(ValueError, "Missing TypeScript input"):
                layout.check_web({**owners, "apps/desktop/src/other.ts": layout.WEB})
        files.append(layout.NATIVE / "src/wrong.ts")
        with patch.object(layout, "output", return_value="\n".join(map(str, files))):
            with self.assertRaisesRegex(ValueError, "Unexpected TypeScript input"):
                layout.check_web({**owners, "apps/desktop/src-tauri/src/wrong.ts": layout.HOST})


if __name__ == "__main__":
    unittest.main()
