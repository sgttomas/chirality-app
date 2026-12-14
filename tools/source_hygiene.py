"""Check tracked source and report suppressions and disabled tests for independent review."""

from __future__ import annotations

import argparse
import ast
from dataclasses import asdict, dataclass
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import tokenize

from changes import Comparison, git


ROOT = Path(__file__).resolve().parents[1]
EXTENSIONS = {".rs", ".py", ".js", ".jsx", ".cjs", ".mjs", ".ts", ".tsx", ".mts", ".cts"}
EXCLUSIONS: frozenset[str] = frozenset()
MARKER = re.compile(r"\b(?:TODO|FIXME|HACK|XXX|WORKAROUND|DEPRECATED)\b", re.I)
HISTORY = re.compile(
    r"\b(?:DEL-\d+-\d+|SOW-\d+|(?:PR|pull request)\s*#?\d+|review[ -]round\s*#?\d+|"
    r"(?:this|last|previous|our) (?:agent )?session\b|session (?:log|notes?|id)\b)", re.I,
)
DISABLE = re.compile(
    r"(?:^|\s)(?:@ts-(?:ignore|expect-error|nocheck)|eslint-disable(?:-line|-next-line)?|"
    r"biome-ignore(?:-all|-start)?|(?:ruff:\s*)?noqa|type:\s*ignore|pyright:\s*ignore|pylint:\s*disable|pragma:\s*no cover|"
    r"(?:v8|istanbul|c8) ignore (?:file|next|start|if|else))\b", re.I,
)
STATEMENT = re.compile(
    r"^(?:(?:export |pub |async )?(?:const|var|let|fn|def|class|function|interface|enum|struct|type)\s+"
    r"[\w$]+(?:\s*[:=(<{]|\s*;)|(?:from [\w.]+ import |import [\w{*].* from |use [\w:]+::)|"
    r"(?:if|while|for|match|switch|try|catch)\b.*[{: ]$|(?:return|raise|throw|break|continue)\b.*;\s*$|"
    r"(?:await |return )?[\w$.]+(?:::\w+)*(?:\(.*\)\s*[;?]*|\s*=[^=].*)$|"
    r"[\]\)}]+[,;)]*$|#\!?\[.+\]$)"
)
TEST_NAME = re.compile(r"(?:^|/)(?:test_[^/]+\.py|.+\.(?:test|spec)\.[^/]+|tests?/)")


@dataclass(frozen=True)
class Finding:
    path: str
    line: int
    rule: str
    review_only: bool = False


def python_tokens(text):
    for item in tokenize.generate_tokens(io.StringIO(text).readline):
        if item.type == tokenize.COMMENT:
            yield dict(kind="comment", line=item.start[0], end=item.end[0], value=item.string[1:])
    for node in ast.walk(ast.parse(text)):
        if isinstance(node, ast.Call):
            func = node.func
            if getattr(func, "attr", getattr(func, "id", "")) in {"skip", "skipIf", "skipUnless", "skipTest", "xfail"}:
                yield dict(kind="test-skip", line=node.lineno, end=node.end_lineno)
        if isinstance(node, ast.Attribute) and node.attr in {"skip", "skipif", "xfail", "expectedFailure"}:
            yield dict(kind="test-skip", line=node.lineno, end=node.end_lineno)
        if isinstance(node, ast.Name) and node.id == "expectedFailure":
            yield dict(kind="test-skip", line=node.lineno, end=node.end_lineno)


def commented_python(line):
    try:
        nodes = ast.parse(line).body
    except (SyntaxError, ValueError):
        return False
    return any(isinstance(s, (ast.Assign, ast.AnnAssign, ast.AugAssign, ast.Assert, ast.Import,
                               ast.ImportFrom, ast.Return, ast.Raise, ast.Pass, ast.Break, ast.Continue))
               or (isinstance(s, ast.Expr) and isinstance(s.value, ast.Call)) for s in nodes)


def justified(text):
    return len(re.findall(r"[A-Za-z]{2,}", text)) >= 2


def check_comment(file, content, start):
    for offset, raw in enumerate(content.splitlines()):
        line = start + offset
        value = raw.lstrip(" */!\t").rstrip()
        if file.startswith(".github/"):
            value = re.sub(r"^Warrant: DEL-\d{2}-\d{2}/(?:AC|REQ)-\d{3} — (?=\S)", "", value)
        if MARKER.search(value):
            yield Finding(file, line, "deferral")
        if HISTORY.search(value):
            yield Finding(file, line, "history")
        if DISABLE.search(value):
            _, _, reason = value.partition("--")
            yield Finding(file, line, "suppression", justified(reason))
            continue
        usage = re.fullmatch(r"[A-Z_][A-Z0-9_]*=<[^>]+> npm run [a-z][a-z0-9:-]*", value)
        if (STATEMENT.match(value) and not usage) or (file.endswith(".py") and commented_python(value)):
            yield Finding(file, line, "disabled-code")


def inspect(sources: dict[str, str], *, exclusions=EXCLUSIONS):
    data = [(name, body) for name, body in sources.items()
            if name not in exclusions and Path(name).suffix in EXTENSIONS]
    batch = [{"file": file, "text": body} for file, body in data if not file.endswith(".py")]
    if batch:
        call = subprocess.run(["node", ROOT / "tools/source_tokens.mjs"], cwd=ROOT, input=json.dumps(batch),
                              text=True, capture_output=True)
        if call.returncode:
            raise ValueError(call.stderr.strip())
        parsed = json.loads(call.stdout)
        if len(parsed) != len(batch):
            raise ValueError("Incomplete source analysis")
        tokens = iter(parsed)
    results = set()
    for name, text in data:
        for token in python_tokens(text) if name.endswith(".py") else next(tokens):
            kind = token["kind"]
            if kind == "comment":
                results.update(check_comment(name, token["value"], token["line"]))
            else:
                review = kind == "test-skip" or justified(token.get("value", ""))
                results.add(Finding(name, token["line"], kind, review))
    return sorted(results, key=lambda f: (f.path, f.line, f.rule))


def scrutiny(diff: Comparison, findings):
    reasons = set()
    for change in diff.changes:
        if change.path in {"tools/source_hygiene.py", "tools/source_tokens.mjs", "tools/changes.py"}:
            reasons.add((change.path, "hygiene policy or exclusions"))
        if TEST_NAME.search(change.path) or change.path.endswith(".rs"):
            reasons.add((change.path, "test or potential embedded check changed"))
        for finding in findings:
            if finding.path == change.path:
                reasons.add((change.path, finding.rule))
    return sorted(reasons)


def scan(root=ROOT):
    names = git(root, "ls-files", "-z").split("\0")
    files = {}
    for name in names:
        if Path(name).suffix in EXTENSIONS:
            path = root / name
            if not path.is_file() or path.is_symlink():
                raise ValueError(f"Unreadable source: {name}")
            files[name] = path.read_text(encoding="utf8")
    return inspect(files)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--base", help="also explain change-specific review reasons from the merge base")
    args = cli.parse_args()
    diff = Comparison.read(ROOT, args.base) if args.base else None
    findings = scan()
    result = {"errors": [asdict(f) for f in findings if not f.review_only],
              "review": [asdict(f) for f in findings if f.review_only]}
    if diff:
        result["changes"] = scrutiny(diff, findings)
        diff.confirm_head()
    print(json.dumps(result, indent=2))
    return int(bool(result["errors"]))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (SyntaxError, tokenize.TokenError, OSError, ValueError) as exc:
        sys.exit(f"Source check failed: {exc}")
