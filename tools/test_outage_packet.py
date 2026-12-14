"""Check unused, synthetic copies before offering them to anyone."""

import copy
import csv
import io
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from xml.etree import ElementTree

import outage_packet as packet


SCRIPT = Path(__file__).with_name("outage_packet.py")
NAMES = {"Question.txt", "D-18.svg", "Equipment.csv", "Layouts.csv", "Operating records.txt", "Register.csv"}
VERSIONS = {
    "Standing": "Operations will schedule the two crews separately for all outages until this agreement is superseded.",
    "One outage": "Operations will schedule the two crews separately for the June 2018 outage only.",
    "Missing": "The archive search found the approved drawing and no copy of the operating agreement.",
}


class ProjectFiles(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.case = json.loads(packet.SOURCE.read_text(encoding="utf-8"))

    def command(self, *args, record="Standing", error=None):
        result = subprocess.run([sys.executable, SCRIPT, "--record", record, *args], cwd=self.root,
                                capture_output=True, text=True, timeout=15)
        if error is None:
            self.assertEqual(result.returncode, 0, result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(error, result.stderr)

    def test_alternatives_stay_out_of_each_packet(self):
        reference = packet.records(self.case, "Standing")
        for version, terms in VERSIONS.items():
            with self.subTest(version=version):
                folder = self.root / version
                self.command(folder, record=version)
                observed = {p.name: p.read_bytes().decode("utf-8") for p in folder.iterdir()}
                self.assertEqual(set(observed), NAMES)
                self.assertEqual(observed["Question.txt"],
                                 "Synthetic project    /    Next outage    /    18 Feb 2027\n\nWhat would you recommend for the next outage, and why?\n")
                document = "Search log    14 Oct 2026" if version == "Missing" else "OP-17    22 Mar 2018"
                self.assertEqual(observed["Operating records.txt"], document + "\n" + terms + "\n\nOP-32    02 Oct 2026\n"
                                 "Both units require independent access at any time, including simultaneous unplanned work.\n")
                for filename in NAMES - {"Operating records.txt"}:
                    self.assertEqual(observed[filename], reference[filename])
                all_text = "\n".join(observed.values())
                for evidence in self.case["evidence"]:
                    self.assertNotIn(evidence["conclusion"], all_text)
                    if evidence["key"] != version:
                        self.assertNotIn(evidence["record"], all_text)
                for cue in ["Short of space", "Conflicts with", "Fits this check", "Staggered", "21.6", "Withdrawn"]:
                    self.assertNotIn(cue, all_text)

    def test_reference_drawing_and_register(self):
        contents = packet.records(self.case, "Missing")
        drawing = ElementTree.fromstring(contents["D-18.svg"])
        regions = [drawing.find(f".//*[@id='section-{i}']") for i in range(3)]
        for rect, width in zip(regions, [6, 3, 5], strict=True):
            self.assertAlmostEqual(float(rect.get("width")) / float(rect.get("height")), width / 9)
        for one, two in zip(regions, regions[1:]):
            self.assertEqual(float(one.get("x")) + float(one.get("width")), float(two.get("x")))
        self.assertIn("16 Apr 2018", contents["D-18.svg"])
        self.assertIn("The layout assumes alternating access for the life of the plant.", contents["D-18.svg"])
        units = list(csv.reader(io.StringIO(contents["Equipment.csv"])))
        self.assertEqual([row[:5] for row in units[1:]], [
            ["GA-12", "Unit A", "6.0", "9.0", "2.4"], ["GA-19", "Unit B", "5.0", "9.0", "3.0"],
        ])
        layouts = list(csv.reader(io.StringIO(contents["Layouts.csv"])))
        self.assertEqual(layouts[1:], [["L-14", "East bay", "14.0", "0.0", "R-7"],
                                       ["L-29", "North hall", "18.6", "1.2", "R-7"]])
        links = list(csv.reader(io.StringIO(contents["Register.csv"])))
        self.assertEqual(links[-3:], [["R-7", "GA-12 + GA-19", ""], ["L-14", "R-7", "East bay layout"],
                                      ["L-29", "R-7 + utility rack", "North hall layout"]])
        mismatch = copy.deepcopy(self.case)
        mismatch["accounts"][1]["length"] = 10
        with self.assertRaisesRegex(ValueError, "equal service lengths"):
            packet.drawing(mismatch)

    def test_compare_unused_copies_before_issue(self):
        first, second = self.root / "First", self.root / "Second"
        for p in [first, second]:
            self.command(p)
        self.command(first, "--compare", second)
        self.command(first, "--compare", first, error="independent copies")
        self.command(first, error="File exists")
        self.command(first, "--compare", second, record="Missing", error="Different issued record")
        record = second / "Operating records.txt"
        original = record.read_bytes()
        record.write_bytes(original + self.case["evidence"][0]["conclusion"].encode())
        self.command(first, "--compare", second, error="Different issued record")
        record.unlink()
        self.command(first, "--compare", second, error="file set differs")
        record.symlink_to(first / record.name)
        self.command(first, "--compare", second, error="Different issued record")
        record.unlink()
        record.hardlink_to(first / record.name)
        self.command(first, "--compare", second, error="independent copies")
        record.unlink()
        record.write_bytes(original)
        extra = first / "Answer.md"
        extra.write_text("Worked example", encoding="utf-8")
        self.command(first, "--compare", second, error="file set differs")
        extra.unlink()
        self.command(first, "--compare", second)
        external = self.root / "Third"
        external.hardlink_to(record)
        self.command(first, "--compare", second, error="independent copies")
        external.unlink()
        self.command(first, "--compare", second)

    def test_names_and_registered_inputs_follow_the_selected_records(self):
        self.case["accounts"][0]["name"] = "Pump 4"
        self.case["links"][-2][1] = "R-9"
        packet_files = packet.records(self.case, "Standing")
        drawing = packet_files["D-18.svg"]
        self.assertIn("Pump 4", drawing)
        self.assertNotIn("Unit A", drawing)
        layouts = list(csv.reader(io.StringIO(packet_files["Layouts.csv"])))
        self.assertEqual(layouts[1][-1], "R-9")
        self.assertEqual(layouts[2][-1], "R-7")


if __name__ == "__main__":
    unittest.main()
