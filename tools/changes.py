"""Resolve one comparison and keep the old side of moves visible to every check."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import re
import subprocess


def git(root: Path, *args: str) -> str:
    result = subprocess.run(["git", *args], cwd=root, capture_output=True)
    if result.returncode:
        raise ValueError(result.stderr.decode(errors="replace").strip() or f"git {args[0]} failed")
    return result.stdout.decode()


def commit(root: Path, revision: str) -> str:
    if not revision or revision.startswith("-"):
        raise ValueError("Missing or invalid revision")
    return git(root, "rev-parse", "--verify", "--end-of-options", revision + "^{commit}").strip()


def clean_head(root: Path) -> str:
    head = commit(root, "HEAD")
    if git(root, "status", "--porcelain=v1", "-z", "--untracked-files=all"):
        raise ValueError("Expected a clean checkout of the commit under examination")
    return head


def paths(root: Path, ref: str) -> set[str]:
    return set(filter(None, git(root, "ls-tree", "-rz", "--name-only", ref).split("\0")))


@dataclass(frozen=True)
class Change:
    path: str
    status: str
    added: frozenset[int]
    removed: frozenset[int]


def hunk_lines(diff: str) -> tuple[frozenset[int], frozenset[int]]:
    before, after = set(), set()
    for line in diff.split("\n"):
        if not line.startswith("@@ "):
            continue
        match = re.match(r"@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@", line)
        if not match:
            raise ValueError(f"Unrecognized diff hunk: {line}")
        for target, start, count in ((before, 1, 2), (after, 3, 4)):
            first = int(match[start])
            target.update(range(first, first + int(match[count] or "1")))
    return frozenset(after), frozenset(before)


@dataclass(frozen=True)
class Comparison:
    root: Path
    base: str
    head: str
    changes: tuple[Change, ...]

    @classmethod
    def read(cls, root: Path, base: str, *, merge_base: bool = True) -> Comparison:
        head = clean_head(root)
        prior = commit(root, base)
        if merge_base:
            prior = git(root, "merge-base", prior, head).strip()
        common = ("--no-ext-diff", "--no-textconv", "--no-renames", "--no-color")
        fields = git(root, "diff", *common, "--name-status", "-z", prior, head, "--").split("\0")
        if fields.pop() or len(fields) % 2:
            raise ValueError("Incomplete Git change list")
        result = []
        for status, name in zip(fields[::2], fields[1::2], strict=True):
            if status not in ("A", "M", "D", "T"):
                raise ValueError(f"Unexpected change {status} in {name}")
            source = ("--text",) if name.endswith((".rs", ".ts", ".tsx")) else ()
            diff = git(root, "--literal-pathspecs", "diff", *common, *source, "-U0", prior, head, "--", name)
            added, removed = hunk_lines(diff)
            result.append(Change(name, status, added, removed))
        return cls(root, prior, head, tuple(result))

    def confirm_head(self) -> None:
        if clean_head(self.root) != self.head:
            raise ValueError("The checkout changed while examining it")
