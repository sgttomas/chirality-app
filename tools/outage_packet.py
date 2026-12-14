"""Assemble one synthetic set of ordinary project records for a controlled comparison."""

import argparse
import csv
from html import escape
from io import StringIO
import json
from pathlib import Path
from textwrap import wrap


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs/examples/maintenance-access/case.json"


def table(rows):
    stream = StringIO(newline="")
    csv.writer(stream).writerows(rows)
    return stream.getvalue()


def drawing(data):
    """The arrangement approved on D-18, independent of the current operating plan."""
    a, b = data["accounts"]
    decision = data["decision"]
    pair, = [ref for ref, basis, _ in data["links"] if basis == f'{a["ref"]} + {b["ref"]}']
    title = f'{a["name"]} and {b["name"]}'
    widths = a["width"], decision["access"], b["width"]
    length = a["length"]
    if length != b["length"] or min(*widths, length) <= 0:
        raise ValueError("D-18 needs positive widths and equal service lengths")
    scale = min(680 / sum(widths), 432 / length)
    left, top = 116, 202
    cuts = [left + sum(widths[:i]) * scale for i in range(4)]
    _, face_a, face_b, right = cuts
    bottom = top + length * scale
    ink, soft, rule, accent = "#1B3541", "#465F67", "#93A4A6", "#16695F"
    parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="1188" height="840" viewBox="0 0 1188 840" role="img">',
        f'<title>{escape(decision["ref"])} · Approved arrangement of {escape(title)}</title>',
        f'<desc>{escape(decision["record"])} West to east, the widths are '
        f'{widths[0]:g} m, {widths[1]:g} m and {widths[2]:g} m. Length {length:g} m.</desc>',
        '<rect width="1188" height="840" fill="#FFFFFF"/>',
        '<g font-family="Helvetica, Arial, sans-serif">',
    ]

    def line(x, y, x2, y2, color=rule, stroke=1):
        parts.append(f'<path d="M{x:g} {y:g} L{x2:g} {y2:g}" fill="none" stroke="{color}" stroke-width="{stroke}"/>')

    def text(x, y, value, size=16, color=ink, bold=False, anchor="start"):
        parts.append(f'<text x="{x:g}" y="{y:g}" text-anchor="{anchor}" fill="{color}" '
                     f'font-size="{size}" font-weight="{700 if bold else 400}">{escape(value)}</text>')

    def dimension(x1, x2, y, label):
        line(x1, y, x2, y, ink)
        for x in (x1, x2):
            line(x - 4, y + 5, x + 4, y - 5, ink, 1.6)
        text((x1 + x2) / 2, y - 7, label, 15, ink, True, "middle")

    parts.append(f'<rect x="30" y="30" width="1128" height="780" fill="none" stroke="{ink}" stroke-width="1.5"/>')
    text(57, 78, "General arrangement", 30, ink, True)
    text(843, 74, "APPROVED", 15, accent, True)
    text(1129, 77, decision["ref"], 26, ink, True, "end")
    line(30, 102, 1158, 102, ink)
    line(816, 102, 816, 714, ink)
    for x in cuts:
        line(x, 125 if x in (left, right) else 164, x, top - 7)
    dimension(left, right, 141, f"{sum(widths):.1f}")
    for i, width in enumerate(widths):
        dimension(cuts[i], cuts[i + 1], 182, f"{width:.1f}")
    for y in (top, bottom):
        line(65, y, left - 7, y)
        line(69, y + 4, 79, y - 4, ink, 1.6)
    line(74, top, 74, bottom, ink)
    middle = (top + bottom) / 2
    parts.append(f'<rect x="49" y="{middle-14:g}" width="50" height="28" fill="#FFFFFF"/>')
    text(74, middle + 5, f"{length:.1f}", 15, ink, True, "middle")
    for index, label in enumerate([a["name"], "Service strip", b["name"]]):
        x, w = cuts[index], widths[index] * scale
        fill = "#E6F3EF" if index == 1 else "#F1F4F5"
        parts.append(f'<rect id="section-{index}" x="{x:g}" y="{top}" width="{w:g}" height="{bottom-top:g}" '
                     f'fill="{fill}" stroke="{ink}" stroke-width="1.6"/>')
        centre, mid = x + w / 2, (top + bottom) / 2
        if index == 1:
            text(centre, mid + 5, label, 17, accent, True, "middle")
        else:
            text(centre, mid - 3, label, 24, ink, True, "middle")
            text(centre, mid + 25, (a if index == 0 else b)["ref"], 16, soft, False, "middle")
    for x in (face_a, face_b):
        line(x, top, x, bottom, accent, 5)
    line(left, 676, left + 33, 676, accent, 5)
    text(left + 46, 682, "Service faces", 16)
    text(right, 682, "West to east", 16, soft, False, "end")
    text(843, 145, "DRAWING NOTES", 14, accent, True)
    for n, words in enumerate(wrap(decision["record"], 33)):
        text(843, 181 + 24 * n, words, 16)
    line(843, 318, 1130, 318)
    text(843, 356, "REFERENCES", 14, accent, True)
    for i, (key, value) in enumerate([(a["ref"], a["name"]), (b["ref"], b["name"]), (pair, "Unit pair")]):
        text(843, 395 + i * 34, key, 16, ink, True)
        text(935, 395 + i * 34, value)
    line(843, 503, 1130, 503)
    text(843, 542, "DIMENSIONS", 14, accent, True)
    text(843, 580, "Plan view. All dimensions in metres.")
    text(843, 607, "Use written dimensions for layout.")
    line(30, 714, 1158, 714, ink)
    for x in (555, 816, 1021):
        line(x, 714, x, 810, ink)
    for x, key, value in [(57, "ARRANGEMENT", f"{pair}   /   {title}"), (577, "APPROVAL DATE", decision["date"]),
                          (843, "PROJECT", "Synthetic case"), (1043, "SHEET", "1 of 1")]:
        text(x, 747, key, 12, soft, True)
        text(x, 783, value, 19, ink, True)
    return "\n".join([*parts, "</g></svg>", ""])


def records(data, version):
    earlier, = [r for r in data["evidence"] if r["key"] == version]
    current = data["current"]
    links = {ref: basis for ref, basis, _ in data["links"]}
    terms = "\n\n".join(f'{r["ref"]}    {r["date"]}\n{r["record"]}' for r in (earlier, current))
    # Select the original fields explicitly. Conclusions and unselected alternatives stay outside.
    return {
        "Question.txt": f'Synthetic project    /    Next outage    /    {data["date"]}\n\n{data["question"]}\n',
        "D-18.svg": drawing(data),
        "Equipment.csv": table([
            ["Reference", "Unit", "Width (m)", "Length (m)", "Clear strip (m)", "Service note"],
            *[[r[k] for k in ("ref", "name", "width", "length", "access", "note")] for r in data["accounts"]],
        ]),
        "Layouts.csv": table([
            ["Drawing", "Location", "Width available (m)", "Utility rack width (m)", "Arrangement"],
            *[[r["ref"], r["name"], r["available"], r["fixed"], links[r["ref"]].partition(" + ")[0]]
              for r in data["layouts"]],
        ]),
        "Operating records.txt": terms + "\n",
        "Register.csv": table([["Reference", "Recorded inputs", "Responsible group"], *data["links"]]),
    }


def issue(folder, contents):
    folder.mkdir()
    for name, content in contents.items():
        with (folder / name).open("xb") as output:
            output.write(content.encode("utf-8"))


def verify(folder, contents):
    if folder.is_symlink() or not folder.is_dir() or {p.name for p in folder.iterdir()} != set(contents):
        raise ValueError("The issued file set differs from the reference")
    for name, content in contents.items():
        path = folder / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Different issued record: {name}")
        if path.stat().st_nlink != 1:
            raise ValueError("Use independent copies of the six files")
        if path.read_bytes() != content.encode("utf-8"):
            raise ValueError(f"Different issued record: {name}")


def main():
    case = json.loads(SOURCE.read_text(encoding="utf-8"))
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--record", choices=[r["key"] for r in case["evidence"]], required=True)
    cli.add_argument("folder", type=Path, help="A new folder for one unused set of files")
    cli.add_argument("--compare", type=Path, help="Check this folder and a second unused copy instead of generating")
    args = cli.parse_args()
    contents = records(case, args.record)
    if args.compare is None:
        issue(args.folder, contents)
        verify(args.folder, contents)
        print(f"Prepared {len(contents)} synthetic project files.")
    else:
        for label, folder in (("First", args.folder), ("Second", args.compare)):
            try:
                verify(folder, contents)
            except ValueError as error:
                raise ValueError(f"{label} folder. {error}") from None
        if args.folder.samefile(args.compare):
            raise ValueError("Use independent copies of the six files")
        print("Both unused sets match the selected records. Check access and opportunity separately.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(f"Project file comparison failed. {error}") from None
