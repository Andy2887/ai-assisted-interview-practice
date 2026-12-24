"""Migrate, seed, and serve a problem's Django app on localhost."""
import atexit
import os
import signal
import socket
import subprocess
import threading
import time

from . import config, problems, runner

PORT = int(os.environ.get("IDE_APP_PORT", "8000"))
ENABLED = os.environ.get("IDE_RUN_BACKEND", "1") != "0"
LOG = config.DATA_DIR / "backend.log"
PIDFILE = config.DATA_DIR / "backend.pid"
READY_TIMEOUT = 30

_lock = threading.Lock()
_proc: subprocess.Popen | None = None
_problem: str | None = None
_log = None


def _alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def _kill(pid: int):
    for sig in (signal.SIGTERM, signal.SIGKILL):
        try:
            os.killpg(pid, sig)
        except (ProcessLookupError, PermissionError):
            try:
                os.kill(pid, sig)
            except (ProcessLookupError, PermissionError):
                return
        deadline = time.time() + 3
        while time.time() < deadline and _alive(pid):
            time.sleep(0.05)
        if not _alive(pid):
            return


def stop():
    global _proc, _problem, _log
    proc = _proc
    _proc = None
    _problem = None
    if proc and proc.poll() is None:
        _kill(proc.pid)
        try:
            proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            proc.kill()
    if _log:
        _log.close()
        _log = None
    if proc is None and PIDFILE.exists():
        try:
            pid = int(PIDFILE.read_text().strip())
        except ValueError:
            pid = 0
        if pid and _alive(pid):
            _kill(pid)
    PIDFILE.unlink(missing_ok=True)


def _port_open() -> bool:
    try:
        with socket.create_connection(("127.0.0.1", PORT), 0.2):
            return True
    except OSError:
        return False


def _wait(proc: subprocess.Popen):
    deadline = time.time() + READY_TIMEOUT
    while time.time() < deadline:
        if proc.poll() is not None:
            tail = LOG.read_text(errors="replace")[-2000:] if LOG.exists() else ""
            raise RuntimeError(f"The problem server stopped.\n{tail}")
        if _port_open():
            return
        time.sleep(0.1)
    raise RuntimeError(f"The problem server did not start on port {PORT}.")


def _manage(python, backend_dir, *args, say=None):
    if say:
        say(f"$ python manage.py {args[0]}\n")
    code, output, timed_out = runner._run(
        [str(python), "manage.py", *args],
        runner.INSTALL_TIMEOUT if args[0] == "migrate" else 60,
        say=say,
        cwd=backend_dir,
        env=runner.clean_env() | {"PYTHONDONTWRITEBYTECODE": "1"},
    )
    if timed_out or code != 0:
        raise runner.CommandFailed(("Timed out.\n" if timed_out else "") + output[-4000:])


def prepare(problem_id: str, say=None):
    """Each Run tests click: migrate, seed (resets sample data), and keep runserver up."""
    if not ENABLED:
        return
    global _proc, _problem, _log
    problems.workspace(problem_id)
    with _lock:
        workspace = problems.workspace(problem_id)
        backend_dir = workspace / "backend"
        python = runner.ensure_venv(problems.source_dir(problem_id) / "backend" / "requirements.txt")
        stop()
        if _port_open():
            raise RuntimeError(f"Port {PORT} is already in use.")
        _manage(python, backend_dir, "migrate", "--noinput", say=say)
        _manage(python, backend_dir, "seed", say=say)
        config.DATA_DIR.mkdir(parents=True, exist_ok=True)
        _log = open(LOG, "ab")
        proc = subprocess.Popen(
            [str(python), "manage.py", "runserver", f"127.0.0.1:{PORT}"],
            cwd=backend_dir,
            env=runner.clean_env() | {"PYTHONDONTWRITEBYTECODE": "1"},
            stdout=_log,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        PIDFILE.write_text(str(proc.pid))
        _proc = proc
        _problem = problem_id
        try:
            _wait(proc)
        except Exception:
            stop()
            raise


atexit.register(stop)
