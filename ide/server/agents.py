"""CLI agents (Claude Code, Codex), used as plain text models: they are given no tools for the project.

Both run in an empty directory with their own instruction files disabled. Their event
streams are watched, and the process is killed if a tool shows up.
"""
import json
import os
import shutil
import signal
import subprocess
import tempfile
import threading
from pathlib import Path

from . import config

TIMEOUT = 240
CODEX_HOME = config.DATA_DIR / "codex-home"
CODEX_DISABLED = (
    "shell_tool", "unified_exec", "multi_agent", "multi_agent_v2", "apps", "plugins", "goals",
    "view_image", "sleep_tool", "computer_use", "browser_use", "image_generation", "hooks",
    "memories", "tool_suggest", "skill_search",
)


class AgentError(Exception):
    pass


def installed(name: str) -> bool:
    return shutil.which(name) is not None


def _env() -> dict:
    """Drop variables that tie a child agent to a surrounding Claude Code session."""
    keep = ("CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CONFIG_DIR")
    return {k: v for k, v in os.environ.items() if k in keep or not k.startswith("CLAUDE")}


def claude_command(system: str, model: str) -> list:
    command = [
        shutil.which("claude") or "claude", "-p",
        "--restricted",  # ignore user/project settings, no code-running tools
        "--strict-mcp-config",  # and no MCP servers
        "--setting-sources", "",
        "--tools", "",  # no tools at all
        "--permission-prompts", "none",
        "--disable-slash-commands",
        "--no-session-persistence",
        "--system-prompt", system,
        "--output-format", "stream-json", "--verbose",
    ]
    return command + (["--model", model] if model else [])


def claude_env() -> dict:
    # Instruction files and memory are off regardless of what is on this machine.
    return _env() | {"CLAUDE_CODE_DISABLE_CLAUDE_MDS": "1", "CLAUDE_CODE_DISABLE_AUTO_MEMORY": "1"}


def codex_command(system: str, model: str, cwd: str) -> list:
    command = [
        shutil.which("codex") or "codex", "exec",
        "--ignore-rules", "--ephemeral", "--skip-git-repo-check",
        "-s", "read-only", "--json", "-C", cwd,
        "-c", 'web_search="disabled"',
        "-c", "agents.enabled=false",
        "-c", "project_doc_max_bytes=0",
        "-c", f"developer_instructions={json.dumps(system)}",
    ]
    for feature in CODEX_DISABLED:
        command += ["--disable", feature]
    if model:
        command += ["-m", model]
    return command + ["-"]


def codex_env() -> dict:
    """A private home holding only the login, so AGENTS.md, config, hooks and skills never load."""
    CODEX_HOME.mkdir(parents=True, exist_ok=True)
    auth = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex")) / "auth.json"
    link = CODEX_HOME / "auth.json"
    if auth.exists() and not link.exists():
        link.unlink(missing_ok=True)
        link.symlink_to(auth)
    return _env() | {"CODEX_HOME": str(CODEX_HOME), "HOME": str(CODEX_HOME)}


def codex_models() -> list:
    cache = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex")) / "models_cache.json"
    try:
        models = json.loads(cache.read_text())["models"]
        return [m["slug"] for m in models if m.get("visibility") != "hide"]
    except (OSError, ValueError, KeyError, TypeError):
        return []


def _stream(command: list, env: dict, cwd: str, prompt: str):
    """Yield parsed JSON events. The process group dies on timeout or when the caller stops early."""
    with tempfile.TemporaryFile() as errors:
        proc = subprocess.Popen(
            command, cwd=cwd, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=errors,
            text=True, start_new_session=True,
        )

        def kill():
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass

        watchdog = threading.Timer(TIMEOUT, kill)
        watchdog.start()
        try:
            proc.stdin.write(prompt)
            proc.stdin.close()
            for line in proc.stdout:
                try:
                    yield json.loads(line)
                except ValueError:
                    continue
            proc.wait()
            errors.seek(0)
            tail = errors.read().decode(errors="replace").strip()[-800:]
            if proc.returncode != 0:
                yield {"type": "process_error", "message": tail or f"exit code {proc.returncode}"}
        finally:
            watchdog.cancel()
            if proc.poll() is None:
                kill()
                proc.wait()


def run_claude(system: str, model: str, prompt: str) -> str:
    result_seen = None
    with tempfile.TemporaryDirectory() as cwd:
        for event in _stream(claude_command(system, model), claude_env(), cwd, prompt):
            kind = event.get("type")
            if kind == "system" and event.get("subtype") == "init":
                if event.get("tools"):
                    raise AgentError(f"Stopped: Claude Code exposed tools ({', '.join(event['tools'])}).")
            elif kind == "result":
                result_seen = event
            elif kind == "process_error" and result_seen is None:
                raise AgentError(event["message"])
    if result_seen is not None:
        if result_seen.get("is_error"):
            message = str(result_seen.get("result") or result_seen.get("subtype"))
            if "authenticate" in message.lower() or "login" in message.lower():
                message += " (run `claude` in a terminal and use /login)"
            raise AgentError(message)
        return result_seen.get("result", "")
    raise AgentError("Claude Code ended without a reply.")


def run_codex(system: str, model: str, prompt: str) -> str:
    reply, failure = "", ""
    with tempfile.TemporaryDirectory() as cwd:
        for event in _stream(codex_command(system, model, cwd), codex_env(), cwd, prompt):
            kind, item = event.get("type"), event.get("item") or {}
            item_type = item.get("type")
            if item_type in ("command_execution", "file_change", "web_search", "collab_tool_call", "mcp_tool_call"):
                raise AgentError(f"Stopped: Codex tried to use a tool ({item_type}).")
            if item_type == "agent_message" and kind == "item.completed":
                reply = item.get("text", "")
            elif kind in ("turn.failed", "error"):
                failure = str((event.get("error") or {}).get("message") or event.get("message"))
            elif kind == "process_error":
                failure = failure or event["message"]
    if not reply:
        raise AgentError(failure or "Codex ended without a reply. Is `codex login` done?")
    return reply
