"""Submitting ends an attempt: a frozen report of the tests, the changes and the questions asked."""
import difflib
import time

from . import assistant, problems, runner


def _changes(problem_id: str) -> list:
    out = []
    for file in problems.files(problem_id):
        if not file["changed"]:
            continue
        original = problems.source_dir(problem_id) / file["path"]
        before = original.read_text(errors="replace").splitlines() if original.is_file() else []
        after = (problems.workspace(problem_id) / file["path"]).read_text(errors="replace").splitlines()
        lines = list(difflib.unified_diff(before, after, lineterm="", n=0))[2:]
        out.append({
            "path": file["path"],
            "created": file["created"],
            "added": sum(line.startswith("+") for line in lines),
            "removed": sum(line.startswith("-") for line in lines),
        })
    return out


def submit(problem_id: str) -> None:
    """Runs every test and stores the report. A stopped or failed run stores nothing."""
    # Taken now: preparing the test environment must not count against the candidate.
    finished = time.time()
    state = problems.state(problem_id)
    if not state.get("started_at") and not state.get("untimed"):
        raise ValueError("Start the attempt before submitting it.")
    if state.get("submission"):
        raise ValueError("This attempt is already submitted. Reset it to start another.")
    result = runner.run_tests(problem_id)
    if result.get("cancelled"):
        return
    started = state.get("started_at")
    # Files that would not import are not tests that failed; show that nothing could run.
    ran = any(t["status"] != "load_error" for t in result["tests"])
    problems.update_state(problem_id, submission={
        "at": finished,
        "seconds_used": round(finished - started) if started else None,
        "passed": result["passed"],
        "total": result["total"] if ran else 0,
        "ok": result["ok"],
        "tests": [{k: t[k] for k in ("id", "name", "group", "status")} for t in result["tests"]],
        "changes": _changes(problem_id),
        "questions": assistant.questions(problem_id),
    })
