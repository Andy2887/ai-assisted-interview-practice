"""Problems come from the practice repo (read-only). Attempts are scratch copies under data/."""
import json
import os
import re
import shutil
import time

from . import config, repo_tools

PROBLEM_ID = re.compile(r"^\d{2}-[a-z0-9-]+$")
WORKSPACES = config.DATA_DIR / "workspaces"
STATE_DIR = config.DATA_DIR / "state"


class NotFound(Exception):
    pass


def source_dir(problem_id: str):
    path = config.PRACTICE_REPO / problem_id
    if not PROBLEM_ID.match(problem_id) or not (path / "PROBLEM.md").is_file():
        raise NotFound(f"No such problem: {problem_id}")
    return path


def app_label(problem_id: str) -> str:
    for tests in sorted((source_dir(problem_id) / "backend").glob("*/tests")):
        if tests.is_dir():
            return tests.parent.name
    raise NotFound("No tests directory found.")


def _copy(problem_id: str, destination):
    ignore = shutil.ignore_patterns(*repo_tools.SKIP_DIRS, *repo_tools.SKIP_FILES, "CLAUDE.md", "AGENTS.md")
    shutil.copytree(source_dir(problem_id), destination, ignore=ignore, symlinks=True)


def workspace(problem_id: str):
    source_dir(problem_id)
    path = WORKSPACES / problem_id
    if not path.exists():
        WORKSPACES.mkdir(parents=True, exist_ok=True)
        _copy(problem_id, path)
    return path


def reset(problem_id: str):
    source_dir(problem_id)
    kept = mode(problem_id)
    shutil.rmtree(WORKSPACES / problem_id, ignore_errors=True)
    (STATE_DIR / f"{problem_id}.json").unlink(missing_ok=True)
    (STATE_DIR / f"{problem_id}.chat.json").unlink(missing_ok=True)
    (STATE_DIR / f"{problem_id}.questions.json").unlink(missing_ok=True)
    (STATE_DIR / f"{problem_id}.notes.md").unlink(missing_ok=True)
    if kept != "guarded":
        update_state(problem_id, mode=kept)
    return workspace(problem_id)


def is_locked(relative: str) -> bool:
    """Test files are read-only, so a pass always means the real tests passed."""
    return "tests" in relative.split("/") or relative.endswith("/tests.py")


def read(problem_id: str, relative: str) -> str:
    target = repo_tools.resolve(workspace(problem_id), relative)
    if not target.is_file():
        raise NotFound("No such file.")
    return repo_tools.read_text(target)


def write(problem_id: str, relative: str, content: str):
    root = workspace(problem_id)
    target = repo_tools.resolve(root, relative)
    canonical = str(target.relative_to(os.path.realpath(root)))
    # Compare case-insensitively: the default macOS filesystem is.
    if is_locked(canonical.lower()):
        raise repo_tools.ToolError("Test files are read-only.")
    if not target.is_file():
        raise NotFound("No such file.")
    target.write_text(content, encoding="utf-8")


def create(problem_id: str, relative: str):
    """New source files only, inside backend/, never among the tests."""
    root = workspace(problem_id)
    target = repo_tools.resolve(root, relative)
    canonical = str(target.relative_to(os.path.realpath(root))).lower()
    if not re.fullmatch(r"[a-z0-9_/.]+", canonical):
        raise repo_tools.ToolError("Use letters, digits and underscores in the file name.")
    if not canonical.startswith("backend/") or not canonical.endswith(".py") or is_locked(canonical):
        raise repo_tools.ToolError("New files must be .py files under backend/, outside the tests.")
    if target.exists():
        raise repo_tools.ToolError("That file already exists.")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text("", encoding="utf-8")


def revert(problem_id: str, relative: str):
    """One file back to how it started. A file the candidate created is removed."""
    root = workspace(problem_id)
    target = repo_tools.resolve(root, relative)
    canonical = str(target.relative_to(os.path.realpath(root)))
    if is_locked(canonical.lower()):
        raise repo_tools.ToolError("Test files are read-only.")
    original = source_dir(problem_id) / canonical
    if original.is_file():
        shutil.copyfile(original, target)
    elif target.is_file():
        target.unlink()
    else:
        raise NotFound("No such file.")


def search(problem_id: str, query: str, limit: int = 100) -> list:
    """Case-insensitive literal search across the scratch copy. Literal, so no pattern can hang it."""
    needle = query.strip().lower()
    if len(needle) < 2:
        return []
    root = workspace(problem_id)
    found = []
    for path in repo_tools.walk(root):
        try:
            text = repo_tools.read_text(path)
        except repo_tools.ToolError:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if needle in line.lower():
                found.append({"path": str(path.relative_to(root)), "line": number, "text": line.strip()[:200]})
                if len(found) >= limit:
                    return found
    return found


def notes(problem_id: str) -> str:
    source_dir(problem_id)
    path = STATE_DIR / f"{problem_id}.notes.md"
    return path.read_text(encoding="utf-8") if path.exists() else ""


def save_notes(problem_id: str, content: str):
    """The candidate's scratch pad. It lives outside the workspace, so the assistant never sees it."""
    source_dir(problem_id)
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    (STATE_DIR / f"{problem_id}.notes.md").write_text(content, encoding="utf-8")


def writable(problem_id: str, relative: str) -> tuple[str, bool]:
    """Whether a proposed change may be offered: (canonical path, is it a new file)."""
    root = workspace(problem_id)
    target = repo_tools.resolve(root, relative)
    canonical = str(target.relative_to(os.path.realpath(root)))
    lowered = canonical.lower()
    if is_locked(lowered):
        raise repo_tools.ToolError("test files are read-only")
    if target.is_file():
        return canonical, False
    if not re.fullmatch(r"[a-z0-9_/.]+", lowered) or not (lowered.startswith("backend/") and lowered.endswith(".py")):
        raise repo_tools.ToolError("new files must be .py files under backend/")
    return canonical, True


def mode(problem_id: str) -> str:
    return state(problem_id).get("mode", "guarded")


def files(problem_id: str) -> list:
    root = workspace(problem_id)
    out = []
    for path in repo_tools.walk(root):
        relative = str(path.relative_to(root))
        original = source_dir(problem_id) / relative
        changed = not original.is_file() or original.read_bytes() != path.read_bytes()
        out.append({"path": relative, "locked": is_locked(relative.lower()), "changed": changed, "created": not original.is_file()})
    return out


def state(problem_id: str) -> dict:
    path = STATE_DIR / f"{problem_id}.json"
    return json.loads(path.read_text()) if path.exists() else {}


def update_state(problem_id: str, **changes) -> dict:
    data = state(problem_id) | changes
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    (STATE_DIR / f"{problem_id}.json").write_text(json.dumps(data))
    return data


def start(problem_id: str, timed: bool):
    """The clock starts when the candidate says so, never just by opening the problem."""
    workspace(problem_id)
    current = state(problem_id)
    if not current.get("started_at") and not current.get("untimed"):
        update_state(problem_id, **({"started_at": time.time()} if timed else {"untimed": True}))


def _score(submission: dict | None) -> dict | None:
    return {k: submission[k] for k in ("passed", "total", "ok", "at")} if submission else None


def listing() -> list:
    out = []
    for folder in sorted(config.PRACTICE_REPO.iterdir()):
        if not PROBLEM_ID.match(folder.name) or not (folder / "PROBLEM.md").is_file():
            continue
        text = (folder / "PROBLEM.md").read_text()
        title = re.search(r"^# (?:Problem: )?(.+)$", text, re.M)
        background = re.search(r"^## Background\s*\n+(.+?)(?:\n\s*\n|\n##|\Z)", text, re.M | re.S)
        sentence = re.split(r"(?<=[.!?])(?<!\bCo\.)(?<!\bInc\.)\s+(?=[A-Z])", " ".join(background.group(1).split()))[0] if background else ""
        meta = {
            key.lower(): value.strip()
            for key, value in re.findall(r"\*\*(Type|Difficulty|Time limit):\*\*\s*([^·\n]+)", text)
        }
        out.append(
            {
                "id": folder.name,
                "title": title.group(1).strip() if title else folder.name,
                "summary": re.sub(r"[*`]", "", sentence),
                "type": meta.get("type", ""),
                "difficulty": meta.get("difficulty", ""),
                "minutes": int((re.findall(r"\d+", meta.get("time limit", "")) or [60])[0]),
                "last_run": state(folder.name).get("last_run"),
                "started_at": state(folder.name).get("started_at"),
                "untimed": state(folder.name).get("untimed", False),
                "mode": state(folder.name).get("mode", "guarded"),
                "submitted": _score(state(folder.name).get("submission")),
            }
        )
    return out
