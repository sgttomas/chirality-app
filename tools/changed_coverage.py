"""Measure a clean App diff with fresh Vitest and LLVM output. Never load a previous report."""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

from changes import Comparison, git, paths
from check_structure import HOST, WEB, WORK, STUDY_STYLE, dispositions, inventory, require


ROOT = Path(__file__).resolve().parents[1]
DESKTOP = Path("apps/desktop")
NATIVE = DESKTOP / "src-tauri"
NATIVE_PROVIDER = "cargo-llvm-cov 0.8.7"


def product_sources(root: Path, ref: str) -> dict[str, str]:
    owners = inventory(paths(root, ref))
    sources = {}
    for name, owner in owners.items():
        if owner in (WORK, WEB) and name not in ("apps/desktop/index.html", STUDY_STYLE):
            require(name.endswith((".ts", ".tsx")), f"Unclassified desktop source: {name}")
            sources[name] = "web"
        if owner == HOST and name.startswith("apps/desktop/src-tauri/src/"):
            require(name.endswith(".rs"), f"Unclassified native source: {name}")
            sources[name] = "rust"
    require(set(sources.values()) == {"web", "rust"}, "Missing live source population")
    return sources


def selection(diff: Comparison, all_lines=False) -> dict[str, set[int]]:
    sources = product_sources(diff.root, diff.head)
    if all_lines:
        return {p: set(range(1, line_count(diff.root / p) + 1)) for p in sorted(sources)}
    return {c.path: set(c.added) for c in diff.changes if c.path in sources and c.added}


def line_count(file):
    content = file.read_bytes()
    return content.count(b"\n") + int(bool(content) and not content.endswith(b"\n"))


def previous_lines(diff: Comparison):
    """Old line numbers cannot receive execution credit from the new source."""
    removed = {}
    for change in diff.changes:
        name = change.path
        if not change.removed and change.status != "D":
            continue
        owners = set(dispositions(name))
        web = bool({WEB, WORK} & owners) and name.endswith((".ts", ".tsx"))
        native = HOST in owners and name.startswith("apps/desktop/src-tauri/src/") and name.endswith(".rs")
        if web or native:
            removed[name] = sorted(change.removed)
    return removed


def unique(entries):
    values = {}
    for key, value in entries:
        require(key not in values, f"Duplicate coverage key {key}")
        values[key] = value
    return values


def number(value, label):
    require(type(value) is int and value >= 0, f"Invalid {label}: {value}")
    return value


def locations(path, record):
    statements, hits = record["statementMap"], record["s"]
    require(set(statements) == set(hits) and len(statements) == record["meta"]["lastStatement"],
            f"Incomplete statement mapping in {path}")
    measured = {}
    for key, span in statements.items():
        start = number(span["start"]["line"], "source line")
        end = number(span["end"]["line"], "source line")
        require(0 < start <= end, f"Invalid statement bounds in {path}")
        count = number(hits[key], "hit count")
        for line in range(start, end + 1):
            measured[line] = min(measured.get(line, count), count)
    functions, calls = record["fnMap"], record["f"]
    require(set(functions) == set(calls) and len(functions) == record["meta"]["lastFunction"],
            f"Incomplete function mapping in {path}")
    for key, function in functions.items():
        line = number(function["loc"]["start"]["line"], "function line")
        count = number(calls[key], "call count")
        measured[line] = min(measured.get(line, count), count)
    branches, counts = record["branchMap"], record["b"]
    require(set(branches) == set(counts) and len(branches) == record["meta"]["lastBranch"],
            f"Incomplete branch mapping in {path}")
    for key, branch in branches.items():
        for part, hits in zip(branch["locations"], counts[key], strict=True):
            line = number(part["start"].get("line", branch["line"]), "branch line")
            hits = number(hits, "branch count")
            measured[line] = min(measured.get(line, hits), hits)
    return measured


def read_web(root, source):
    results = {}
    for key, record in json.loads(source, object_pairs_hook=unique).items():
        path = Path(key)
        require(path.is_absolute() and key == record["path"], f"Ambiguous source mapping: {key}")
        name = path.resolve().relative_to(root).as_posix()
        require(name not in results, f"Ambiguous file: {name}")
        results[name] = locations(name, record)
    return results


def read_native(root, source):
    export = json.loads(source, object_pairs_hook=unique)
    require(export["type"] == "llvm.coverage.json.export", "Unexpected LLVM report")
    unit, = export["data"]
    results = {}
    for file in unit["files"]:
        path = Path(file["filename"])
        require(path.is_absolute(), f"Ambiguous native path: {path}")
        name = path.resolve().relative_to(root).as_posix()
        require(name not in results, f"Duplicate native source: {name}")
        segments = file["segments"]
        require(segments and not segments[-1][3], f"Incomplete native map in {name}")
        lines = {}
        for segment in segments:
            line, column, count, active, start, gap = segment
            require(number(line, "native line") and number(column, "native column"), f"Invalid location in {name}")
            number(count, "native hit count")
            require(all(type(flag) is bool for flag in (active, start, gap)), f"Invalid region in {name}")
        for current, following in zip(segments, segments[1:]):
            line, column, count, active, start, gap = current
            require((line, column) < tuple(following[:2]), f"Unordered regions in {name}")
            if active and not gap:
                last = following[0] - int(following[1] == 1)
                for at in range(line, last + 1):
                    if at != line or start:
                        lines[at] = max(lines.get(at, 0), count)
        results[name] = lines
    results.pop("apps/desktop/src-tauri/build.rs", None)
    return results


def compare_native_lines(root, counts, source):
    """Check region mapping against LLVM's own per-source line export from the same profiles."""
    lines = {}
    current = None
    for row in source.splitlines():
        if row.startswith("SF:"):
            path = Path(row[3:])
            require(current is None and path.is_absolute(), f"Invalid line record: {row}")
            current = path.resolve().relative_to(root).as_posix()
            require(current not in lines, f"Duplicate line record: {current}")
            lines[current] = {}
        elif row.startswith("DA:"):
            at, hits = map(int, row[3:].split(","))
            require(current and at > 0 and hits >= 0 and at not in lines[current], f"Invalid line: {row}")
            lines[current][at] = hits
        elif row == "end_of_record":
            require(current, "Unexpected end of line record")
            current = None
    require(current is None, "Incomplete native line record")
    lines.pop("apps/desktop/src-tauri/build.rs", None)
    require(counts.keys() == lines.keys(), "Native line and region sources differ")
    for name in counts:
        require(counts[name] == lines[name], f"Native lines and regions disagree in {name}")


@dataclass(frozen=True)
class Measurement:
    head: str
    hashes: dict[str, str]
    counts: dict[str, dict[int, int]]


def fingerprints(root, files):
    return {name: sha256((root / name).read_bytes()).hexdigest() for name in files}


def assess(diff, selected, reports):
    measured = {}
    for report in reports:
        require(report.head == diff.head, "Stale report revision")
        require(report.hashes == fingerprints(diff.root, report.counts), "Source or report population changed")
        for name, counts in report.counts.items():
            require(counts, f"No executable locations reported for {name}")
            destination = measured.setdefault(name, {})
            if destination:
                require(destination.keys() == counts.keys(), f"Inconsistent source mapping for {name}")
            length = line_count(diff.root / name)
            for line, count in counts.items():
                require(0 < line <= length, f"Unmapped line in {name}: {line}")
                destination[line] = max(destination.get(line, 0), number(count, "hit count"))
    require(set(selected) == measured.keys(), f"Coverage population mismatch: {sorted(set(selected) ^ measured.keys())}")
    rows = []
    for name, lines in selected.items():
        counts = measured[name]
        found = sorted(lines & counts.keys())
        rows.append({"path": name, "measured": found, "uncovered": [n for n in found if counts[n] == 0],
                     "outside_execution_map": sorted(lines - counts.keys())})
    return rows


def check_provider(app):
    manifest = json.loads((app / "package.json").read_text())["devDependencies"]
    lock = json.loads((app / "package-lock.json").read_text())["packages"]
    require(not (app / "node_modules").is_symlink(), "Use a local clean install of the desktop dependencies")
    for package in ["vitest", "@vitest/coverage-v8"]:
        relative = "node_modules/" + package
        directory = app / relative
        require(directory.resolve().is_relative_to((app / "node_modules").resolve()),
                f"Provider outside desktop dependencies: {package}")
        installed = json.loads((directory / "package.json").read_text())
        require(installed["name"] == package and installed["version"] == manifest[package]
                == lock[relative]["version"] == lock[""]["devDependencies"][package] == manifest["vitest"],
                f"Unexpected {package} version")


def native_tools():
    rust = subprocess.check_output(["rustc", "-vV"], text=True).splitlines()
    target = next(line.removeprefix("host: ") for line in rust if line.startswith("host: "))
    sysroot = subprocess.check_output(["rustc", "--print", "sysroot"], text=True).strip()
    directory = Path(sysroot) / "lib/rustlib" / target / "bin"
    present = [tool for tool in ("llvm-profdata", "llvm-cov") if os.access(directory / tool, os.X_OK)]
    provider = "absent"
    if shutil.which("cargo-llvm-cov"):
        provider = subprocess.check_output(["cargo", "llvm-cov", "--version"], text=True).strip()
    return directory, {"rust": rust[0], "host": target, "provider": provider, "rust_tools": present,
            "available": provider == NATIVE_PROVIDER and len(present) == 2}


def collect(diff: Comparison, selected, *, web_tests=()):
    root = diff.root
    app = root / DESKTOP
    sources = product_sources(root, diff.head)
    reports = []
    with TemporaryDirectory(prefix="app-coverage-") as tmp:
        folder = Path(tmp)
        env = {**os.environ, "CODEX_HOME": str(folder / "home"), "CARGO_INCREMENTAL": "0", "CARGO_NET_OFFLINE": "true"}
        for kind in ("web", "rust"):
            wanted = {name for name in selected if sources[name] == kind}
            if not wanted:
                continue
            original = fingerprints(root, wanted)
            if kind == "web":
                check_provider(app)
                include = ["--coverage.include=" + Path(p).relative_to(DESKTOP).as_posix() for p in sorted(wanted)]
                subprocess.run([app / "node_modules/.bin/vitest", "run", *web_tests, "--coverage.enabled=true",
                                "--coverage.provider=v8", "--coverage.reporter=json",
                                f"--coverage.reportsDirectory={folder / 'web'}", *include],
                               cwd=app, check=True, env=env, stdout=sys.stderr)
                counts = read_web(root, (folder / "web/coverage-final.json").read_text())
            else:
                output = folder / "rust.json"
                lines = folder / "rust.lcov"
                try:
                    directory, tools = native_tools()
                except (StopIteration, IndexError, subprocess.CalledProcessError) as exc:
                    raise ValueError("Native provider probe failed") from exc
                require(tools["available"], f"Need preinstalled {NATIVE_PROVIDER} and matching Rust LLVM tools: {tools}")
                env.update(LLVM_COV=str(directory / "llvm-cov"), LLVM_PROFDATA=str(directory / "llvm-profdata"))
                subprocess.run(["cargo", "llvm-cov", "--locked", "--offline", "--json", "--output-path", output],
                               cwd=root / NATIVE, env=env, check=True, stdout=sys.stderr)
                counts = read_native(root, output.read_text())
                report = subprocess.run(["cargo", "llvm-cov", "report", "--lcov", "--output-path", lines],
                                        cwd=root / NATIVE, env=env, stdout=sys.stderr)
                require(report.returncode == 0, "LLVM line report unavailable")
                compare_native_lines(root, counts, lines.read_text())
                require(counts.keys() == {p for p, k in sources.items() if k == "rust"},
                        "LLVM did not account for the complete native product")
                counts = {n: counts[n] for n in wanted}
            require(wanted == counts.keys(), f"Unmapped {kind} sources: {sorted(wanted ^ counts.keys())}")
            reports.append(Measurement(diff.head, original, counts))
        diff.confirm_head()
    return reports


def main(*, web_tests=()):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--base", required=True)
    cli.add_argument("--direct", action="store_true", help="compare the exact before commit of a push")
    cli.add_argument("--all-lines", action="store_true", help="diagnose every current source, including legacy lines")
    args = cli.parse_args()
    diff = Comparison.read(ROOT, args.base, merge_base=not args.direct)
    selected = selection(diff, args.all_lines)
    removed = previous_lines(diff)
    rows = assess(diff, selected, collect(diff, selected, web_tests=web_tests))
    diff.confirm_head()
    print(json.dumps({"base": diff.base, "head": diff.head, "tree": git(ROOT, "rev-parse", "HEAD^{tree}").strip(),
                      "selection": "all" if args.all_lines else "diff", "files": rows,
                      "removed_lines_for_review": removed,
                      "result": "removed product source needs review" if removed and not rows else
                      "no changed product lines" if not rows else
                      "uncovered" if any(r["uncovered"] for r in rows) else "covered"}, indent=2))
    if removed and not rows:
        return 2
    return int(any(r["uncovered"] for r in rows))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, KeyError, TypeError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"Coverage unavailable: {exc}", file=sys.stderr)
        sys.exit(2)
