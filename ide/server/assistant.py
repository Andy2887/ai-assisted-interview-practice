"""One chat turn: give the model its instructions and the project, then pass on what it says.

The chat history lives here, not in the browser, so earlier turns cannot be forged.
"""
import json
import re
import threading
import time

from . import agents, config, open_mode, problems, providers

MAX_HISTORY = 6
_locks: dict[str, threading.Lock] = {}


def _file(problem_id: str):
    problems.source_dir(problem_id)
    return problems.STATE_DIR / f"{problem_id}.chat.json"


def history(problem_id: str) -> list:
    path = _file(problem_id)
    return json.loads(path.read_text()) if path.exists() else []


def questions(problem_id: str) -> list:
    """Every question of this attempt. The chat is trimmed and can be cleared, so this is kept apart."""
    path = problems.STATE_DIR / f"{problem_id}.questions.json"
    return json.loads(path.read_text()) if path.exists() else []


def clear(problem_id: str):
    _file(problem_id).unlink(missing_ok=True)


def _remember(problem_id: str, question: str, answer: str, edits: list | None = None):
    mode = problems.mode(problem_id)
    asked = questions(problem_id) + [{
        "at": time.time(), "mode": mode, "question": question, "proposed": [e["path"] for e in edits or []],
    }]
    turns = history(problem_id) + [
        {"role": "user", "content": question, "mode": mode},
        {"role": "assistant", "content": answer, "mode": mode, **({"edits": edits} if edits else {})},
    ]
    problems.STATE_DIR.mkdir(parents=True, exist_ok=True)
    _file(problem_id).write_text(json.dumps(turns[-60:]))
    (problems.STATE_DIR / f"{problem_id}.questions.json").write_text(json.dumps(asked))


def transcript(messages: list) -> str:
    """CLI agents take one prompt. Earlier turns go in as JSON so no text can pose as a new turn."""
    *earlier, latest = messages
    if not earlier:
        return latest["content"]
    return f"Earlier turns, as JSON data:\n{json.dumps(earlier)}\n\n{latest['content']}"


def ask_model(connection: str, model: str, system: str, messages: list) -> str:
    if connection == "claude":
        return agents.run_claude(system, model, transcript(messages))
    if connection == "codex":
        return agents.run_codex(system, model, transcript(messages))
    if connection == "anthropic":
        return providers.run_anthropic(system, model, messages)
    if connection == "openai":
        key = config.api_key("openai_api_key")
        if not key:
            raise providers.ProviderError("Add an OpenAI API key in Settings.")
        return providers.run_openai_compatible(providers.openai_base(), key, system, model, messages)
    raise providers.ProviderError("Unknown connection.")


def interview_prompt(body: str, open_file: str) -> str:
    """The practice repo's own rules, read on every turn so edits to them apply at once."""
    rules = (config.PRACTICE_REPO / "CLAUDE.md").read_text()
    opened = f"\nThe candidate currently has `{open_file}` open." if re.fullmatch(r"[A-Za-z0-9_./-]+", open_file) else ""
    return (
        f"{rules}\n## This session\n\nYou have no tools here, so you cannot read, edit or run anything yourself. "
        "The project files below, with numbered lines, are what you can see."
        f"{opened}\n\n<context>\n{body}\n</context>\n"
    )


def reply(problem_id: str, connection: str, model: str, question: str, open_file: str, emit) -> dict:
    """Returns {"text"}, plus the proposed changes in open mode."""
    with _locks.setdefault(problem_id, threading.Lock()):
        mode = problems.mode(problem_id)
        opened = mode == "open"
        body, used = open_mode.material(problem_id, open_file, numbered=not opened)
        for path in used:
            emit("read_file", {"path": path})
        # Explain-only turns never include open-mode answers, which may hold the solution.
        earlier = [
            m for m in history(problem_id)
            if opened or m["mode"] != "open"
        ][-MAX_HISTORY:]
        messages = [{"role": m["role"], "content": m["content"]} for m in earlier]
        messages.append({"role": "user", "content": question})
        system = (open_mode.system_prompt if opened else interview_prompt)(body, open_file)
        draft = ask_model(connection, model, system, messages).strip()
        edits = []
        if opened:
            draft, edits = open_mode.proposals(problem_id, draft)
            draft = draft or ("Proposed changes are below." if edits else "")
        text = draft or "(empty reply)"
        _remember(problem_id, question, text, edits)
        return {"text": text, **({"edits": edits} if opened else {})}
