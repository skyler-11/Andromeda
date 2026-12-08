"""Warn about files over ~400 lines and Python functions over ~50 lines (IDENTITY.md principle 6).

These are review prompts, not failures: the script always exits 0. In GitHub Actions the
warnings appear as annotations on the files. Run from the repository root:

    python tools/check_sizes.py
"""

import ast
import os
import sys
from pathlib import Path

FILE_LIMIT = 400
FUNCTION_LIMIT = 50
ROOTS = ("backend/app", "backend/tests", "frontend/src", "e2e/tests")
SUFFIXES = {".py", ".ts", ".tsx"}
# Generated or historical files nobody edits by hand.
SKIP_PARTS = {"migrations", "__pycache__", "node_modules"}
SKIP_NAMES = {"schema.gen.ts"}


def _warn(path: Path, line: int, message: str) -> None:
    if os.environ.get("GITHUB_ACTIONS") == "true":
        print(f"::warning file={path.as_posix()},line={line}::{message}")
    else:
        print(f"{path.as_posix()}:{line}: {message}")


def _long_functions(source: str) -> list[tuple[int, str, int]]:
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return []
    found = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.end_lineno:
            length = node.end_lineno - node.lineno + 1
            if length > FUNCTION_LIMIT:
                found.append((node.lineno, node.name, length))
    return found


def main(root: Path) -> int:
    count = 0
    for base in ROOTS:
        for path in sorted((root / base).rglob("*")):
            if path.suffix not in SUFFIXES or path.name in SKIP_NAMES:
                continue
            if SKIP_PARTS & set(path.parts):
                continue
            source = path.read_text(encoding="utf-8")
            relative = path.relative_to(root)
            lines = source.count("\n") + 1
            if lines > FILE_LIMIT:
                _warn(relative, 1, f"{lines} lines (review prompt: about {FILE_LIMIT})")
                count += 1
            if path.suffix == ".py":
                for line, name, length in _long_functions(source):
                    message = f"{name}() is {length} lines (review prompt: about {FUNCTION_LIMIT})"
                    _warn(relative, line, message)
                    count += 1
    print(f"{count} size warning(s). Split by responsibility where it helps (ARCHITECTURE.md 9).")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(__file__).resolve().parents[1]))
