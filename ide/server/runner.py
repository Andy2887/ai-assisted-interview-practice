"""Run a workspace's real Django tests in an app-managed venv."""
import codecs
import hashlib
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from functools import partial
from pathlib import Path

from . import config, problems

VENVS = config.DATA_DIR / "venvs"
TEST_TIMEOUT = 120
INSTALL_TIMEOUT = 600
MAX_TRANSCRIPT = 200_000
_venv_lock = threading.Lock()
_run_locks: dict[str, threading.Lock] = {}
_running: dict[str, subprocess.Popen] = {}
_cancelled: set[str] = set()
_transcripts: dict[str, list[str]] = {}


class CommandFailed(RuntimeError):
    """A setup command failed. Its output is already in the transcript."""


def cancel(problem_id: str):
    proc = _running.get(problem_id)
    if proc and proc.poll() is None:
        _cancelled.add(problem_id)
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass


def clean_env() -> dict:
    """Test code must not inherit the user's API keys or the server's own Python settings."""
    drop = ("ANTHROPIC_", "OPENAI_", "CLAUDE", "DJANGO_", "PYTHON", "VIRTUAL_ENV")
    return {k: v for k, v in os.environ.items() if not k.startswith(drop)}


def _say(problem_id: str, text: str):
    _transcripts.setdefault(problem_id, []).append(text)


def transcript(problem_id: str) -> str:
    """What a terminal would show for this problem's current or latest run."""
    # "backend/shop/views.py" reads better than the whole path to the scratch copy.
    prefix = f"{os.path.realpath(problems.WORKSPACES / problem_id)}/"
    return "".join(_transcripts.get(problem_id, [])).replace(prefix, "")[-MAX_TRANSCRIPT:]


def _run(command, timeout, key: str = "", say=None, **kwargs):
    """subprocess with a timeout that kills the whole process group. `say` gets the output as it arrives."""
    proc = subprocess.Popen(
        command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True, **kwargs
    )
    if key:
        _running[key] = proc
    chunks = []

    def read():
        # Not line by line: the row of dots has to appear as the tests run.
        decoder = codecs.getincrementaldecoder("utf-8")(errors="replace")
        with proc.stdout as stream:
            while data := stream.read1():
                text = decoder.decode(data)
                chunks.append(text)
                if say:
                    say(text)

    reader = threading.Thread(target=read, daemon=True)
    reader.start()
    deadline = time.monotonic() + timeout
    reader.join(timeout)
    try:
        # Output can end before the process does, so both have to finish in time.
        code = proc.wait(max(deadline - time.monotonic(), 0.1))
        timed_out = reader.is_alive()
    except subprocess.TimeoutExpired:
        timed_out = True
    if timed_out:
        os.killpg(proc.pid, signal.SIGKILL)
        reader.join()
        proc.wait()
        code = -1
        if say:
            say(f"\nStopped after {timeout} seconds.\n")
    return code, "".join(chunks), timed_out


def ensure_venv(requirements: Path, say=None) -> Path:
    """One venv per distinct requirements.txt, built once."""
    digest = hashlib.sha256(requirements.read_bytes()).hexdigest()[:12]
    venv = VENVS / digest
    python = venv / "bin" / "python"
    with _venv_lock:
        if (venv / ".ready").exists():
            return python
        shutil.rmtree(venv, ignore_errors=True)
        VENVS.mkdir(parents=True, exist_ok=True)
        uv = shutil.which("uv")
        if uv:
            steps = [
                [uv, "venv", "--python", sys.executable, str(venv)],
                [uv, "pip", "install", "--python", str(python), "-r", str(requirements)],
            ]
        else:
            steps = [
                [sys.executable, "-m", "venv", str(venv)],
                [str(python), "-m", "pip", "install", "-r", str(requirements)],
            ]
        if say:
            say("$ pip install -r requirements.txt\n")
        for step in steps:
            code, output, timed_out = _run(step, INSTALL_TIMEOUT, say=say, env=clean_env())
            if code != 0:
                raise CommandFailed(("Install timed out.\n" if timed_out else "") + output[-4000:])
        (venv / ".ready").touch()
    return python


def run_tests(problem_id: str) -> dict:
    lock = _run_locks.setdefault(problem_id, threading.Lock())
    with lock:
        _transcripts[problem_id] = []
        say = partial(_say, problem_id)
        backend_dir = problems.workspace(problem_id) / "backend"
        label = problems.app_label(problem_id)
        # The original requirements, so editing the scratch copy cannot install arbitrary packages.
        python = ensure_venv(problems.source_dir(problem_id) / "backend" / "requirements.txt", say)
        from .backend import prepare
        prepare(problem_id, say)
        with tempfile.TemporaryDirectory() as tmp:
            result_file = Path(tmp) / "results.json"
            env = clean_env() | {
                "PYTHONPATH": str(config.SERVER_DIR / "json_runner"),
                "PYTHONDONTWRITEBYTECODE": "1",
                "PYTHONUNBUFFERED": "1",  # stdout and stderr interleave as they would in a terminal
                "PYTHON_COLORS": "0",  # the page shows plain text, not escape codes
                "NO_COLOR": "1",
                "IDE_RESULT_FILE": str(result_file),
            }
            say(f"$ python manage.py test {label}\n")
            code, _, _ = _run(
                [str(python), "manage.py", "test", label, "--noinput", "--testrunner=ide_json_runner.Runner"],
                TEST_TIMEOUT,
                key=problem_id,
                say=say,
                cwd=backend_dir,
                env=env,
            )
            _running.pop(problem_id, None)
            if problem_id in _cancelled:
                _cancelled.discard(problem_id)
                say("^C\n")
                return {"cancelled": True, "console": transcript(problem_id)}
            tests = json.loads(result_file.read_text()) if result_file.exists() else []
        passed = sum(t["status"] == "passed" for t in tests)
        summary = {
            "tests": sorted(tests, key=lambda t: (t["group"], t["name"])),
            "passed": passed,
            "total": len(tests),
            "console": transcript(problem_id),
            "ok": code == 0 and bool(tests),
            "at": time.time(),
        }
        problems.update_state(
            problem_id,
            last_run={k: summary[k] for k in ("passed", "total", "ok", "at")},
            last_result=summary,
        )
        return summary
