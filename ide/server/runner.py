"""Run a workspace's real Django tests in an app-managed venv."""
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
from pathlib import Path

from . import config, problems

VENVS = config.DATA_DIR / "venvs"
TEST_TIMEOUT = 120
INSTALL_TIMEOUT = 600
_venv_lock = threading.Lock()
_run_locks: dict[str, threading.Lock] = {}
_running: dict[str, subprocess.Popen] = {}
_cancelled: set[str] = set()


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


def _run(command, timeout, key: str = "", **kwargs):
    """subprocess with a timeout that kills the whole process group."""
    proc = subprocess.Popen(
        command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True, **kwargs
    )
    if key:
        _running[key] = proc
    try:
        output, _ = proc.communicate(timeout=timeout)
        return proc.returncode, output.decode(errors="replace"), False
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, signal.SIGKILL)
        output, _ = proc.communicate()
        return -1, output.decode(errors="replace"), True


def ensure_venv(requirements: Path) -> Path:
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
        for step in steps:
            code, output, timed_out = _run(step, INSTALL_TIMEOUT, env=clean_env())
            if code != 0:
                raise RuntimeError(("Install timed out.\n" if timed_out else "") + output[-4000:])
        (venv / ".ready").touch()
    return python


def _merge(previous: list, fresh: list) -> list:
    """A partial run replaces the tests it ran and leaves the others as they were."""
    ran = {t["id"]: t for t in fresh}
    merged = [ran.pop(t["id"], t) for t in previous]
    return merged + list(ran.values())


def run_tests(problem_id: str, only: list | None = None) -> dict:
    lock = _run_locks.setdefault(problem_id, threading.Lock())
    with lock:
        workspace = problems.workspace(problem_id)
        backend_dir = workspace / "backend"
        label = problems.app_label(problem_id)
        previous = problems.state(problem_id).get("last_result")
        # Only tests that the last run reported may be picked, so nothing else reaches the command line.
        known = {t["id"] for t in (previous or {}).get("tests", [])}
        wanted = [t for t in only or [] if t in known]
        if only and not wanted:
            raise ValueError("Those tests were not in the last run. Run all tests first.")
        started = time.time()
        # The original requirements, so editing the scratch copy cannot install arbitrary packages.
        python = ensure_venv(problems.source_dir(problem_id) / "backend" / "requirements.txt")
        from .backend import prepare
        prepare(problem_id)
        with tempfile.TemporaryDirectory() as tmp:
            result_file = Path(tmp) / "results.json"
            env = clean_env() | {
                "PYTHONPATH": str(config.SERVER_DIR / "json_runner"),
                "PYTHONDONTWRITEBYTECODE": "1",
                "PYTHON_COLORS": "0",  # tracebacks are shown in a browser, not a terminal
                "NO_COLOR": "1",
                "IDE_RESULT_FILE": str(result_file),
            }
            code, output, timed_out = _run(
                [str(python), "manage.py", "test", *(wanted or [label]), "--noinput", "--testrunner=ide_json_runner.Runner"],
                TEST_TIMEOUT,
                key=problem_id,
                cwd=backend_dir,
                env=env,
            )
            _running.pop(problem_id, None)
            if problem_id in _cancelled:
                _cancelled.discard(problem_id)
                return {"cancelled": True}
            tests = json.loads(result_file.read_text()) if result_file.exists() else []
        # "backend/shop/views.py" reads better than the whole path to the scratch copy.
        prefix = f"{os.path.realpath(workspace)}/"
        output = output.replace(prefix, "")
        for test in tests:
            test["output"] = test["output"].replace(prefix, "")
        partial = bool(wanted)
        if partial and tests:
            tests = _merge(previous["tests"], tests)
            code = 0 if all(t["status"] in ("passed", "skipped") for t in tests) else 1
        passed = sum(t["status"] == "passed" for t in tests)
        summary = {
            "partial": partial,
            "tests": sorted(tests, key=lambda t: (t["group"], t["name"])),
            "passed": passed,
            "total": len(tests),
            "seconds": round(time.time() - started, 1),
            "timed_out": timed_out,
            # When nothing was collected (syntax error in settings, etc.), the console is the only clue.
            "console": output[-20000:],
            "ok": code == 0 and bool(tests),
        }
        now = time.time()
        summary["at"] = now
        problems.update_state(
            problem_id,
            last_run={"passed": passed, "total": len(tests), "ok": summary["ok"], "at": now},
            last_result=summary,
        )
        return summary
