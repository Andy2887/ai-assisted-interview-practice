"""Reading a workspace safely: every path stays inside it."""
import os
from pathlib import Path

SKIP_DIRS = {".venv", "venv", "node_modules", "__pycache__", ".git", "dist"}
SKIP_FILES = {"db.sqlite3", ".DS_Store"}
MAX_FILE_BYTES = 400_000


class ToolError(Exception):
    pass


def resolve(root: Path, relative: str) -> Path:
    """Resolve a workspace-relative path. realpath also defeats symlink escapes."""
    root = Path(os.path.realpath(root))
    target = Path(os.path.realpath(root / (relative or ".")))
    if target != root and root not in target.parents:
        raise ToolError("Path is outside the workspace.")
    if SKIP_DIRS.intersection(target.relative_to(root).parts) or target.name in SKIP_FILES:
        raise ToolError("Path is not available.")
    return target


def walk(root: Path):
    for folder, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
        for name in sorted(files):
            path = Path(folder) / name
            if name not in SKIP_FILES and not path.is_symlink():
                yield path


def read_text(path: Path) -> str:
    if path.stat().st_size > MAX_FILE_BYTES:
        raise ToolError("File is too large.")
    try:
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError as exc:
        raise ToolError("File is not text.") from exc
