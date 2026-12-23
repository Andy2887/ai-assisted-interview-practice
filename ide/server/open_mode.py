"""What the assistant is shown, and the file changes it may propose in open mode.

It has no tools. A proposal is only text until the candidate applies it in the editor.
"""
import re
from pathlib import Path

from . import problems, repo_tools

PROMPT = (Path(__file__).parent / "open_prompt.md").read_text()
MAX_CONTEXT = 60_000
BLOCK = re.compile(r'<file path="([^"\n]+)">\n?(.*?)\n?</file>', re.S)
FENCED = re.compile(r"\A```[\w-]*\n(.*?)\n```\Z", re.S)
SOURCE = (".py", ".js", ".jsx", ".ts", ".tsx")


def material(problem_id: str, open_file: str, numbered: bool = False) -> tuple[str, list]:
    """The statement and the source, the open file and the backend first, up to a size limit."""
    root = problems.workspace(problem_id)
    paths = [str(p.relative_to(root)) for p in repo_tools.walk(root)]
    paths = [p for p in paths if p.endswith(SOURCE) and "/migrations/" not in p and not p.endswith("__init__.py")]
    paths.sort(key=lambda p: (p != open_file, problems.is_locked(p.lower()), not p.startswith("backend/"), p))
    statement = (problems.source_dir(problem_id) / "PROBLEM.md").read_text()
    blocks, used, total = [f"--- PROBLEM.md\n{statement}"], [], len(statement)
    for path in paths:
        try:
            text = repo_tools.read_text(repo_tools.resolve(root, path))
        except repo_tools.ToolError:
            continue
        # Numbers are for pointing at lines. Open mode goes without, so none end up in a proposed file.
        if numbered:
            text = "\n".join(f"{n}\t{line}" for n, line in enumerate(text.splitlines(), 1))
        if total + len(text) > MAX_CONTEXT:
            continue
        total += len(text)
        blocks.append(f"--- {path}\n{text}")
        used.append(path)
    return "\n\n".join(blocks), used


def system_prompt(body: str, open_file: str) -> str:
    opened = f"\nThe candidate currently has `{open_file}` open.\n" if re.fullmatch(r"[A-Za-z0-9_./-]*", open_file) and open_file else ""
    return f"{PROMPT}{opened}\n## Context\n\n<context>\n{body}\n</context>\n"


def proposals(problem_id: str, reply: str) -> tuple[str, list]:
    """Splits a reply into what to show and the changes it proposes. Disallowed paths are named, not offered."""
    root = problems.workspace(problem_id)
    edits, refused = {}, []
    for path, content in BLOCK.findall(reply):
        content = FENCED.sub(r"\1", content.strip("\n")) + "\n"
        try:
            relative, created = problems.writable(problem_id, path)
        except (repo_tools.ToolError, problems.NotFound) as exc:
            refused.append(f"`{path}`: {exc}")
            continue
        before = "" if created else repo_tools.read_text(root / relative)
        if before != content:
            edits[relative] = {"path": relative, "before": before, "after": content, "created": created}
    text = BLOCK.sub("", reply).strip()
    if '<file path="' in text:
        text = text.split('<file path="')[0].strip() + "\n\nThe reply was cut off mid-file, so that change cannot be applied."
    if refused:
        text += "\n\nNot offered: " + "; ".join(refused)
    return text, list(edits.values())
