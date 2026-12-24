"""Local web server. Bound to 127.0.0.1; it can write files and run code, so requests are checked."""
import json
import os
import queue
import threading
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import agents, assistant, backend, config, problems, providers, runner, submission
from .repo_tools import ToolError

PORT = int(os.environ.get("IDE_PORT", "8790"))
HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
ORIGINS = set(HOSTS)
# Under `npm run dev` the page comes from Vite, which proxies here; only that origin is added.
if web_port := os.environ.get("IDE_WEB_PORT"):
    ORIGINS |= {f"127.0.0.1:{web_port}", f"localhost:{web_port}"}

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def local_only(request: Request, call_next):
    # Host check stops DNS rebinding; the custom header forces a CORS preflight we never grant.
    if request.headers.get("host") not in HOSTS:
        return JSONResponse({"detail": "Unknown host."}, 403)
    if request.url.path.startswith("/api/"):
        origin = request.headers.get("origin")
        if request.headers.get("x-ide") != "1" or (origin and origin.split("//")[-1] not in ORIGINS):
            return JSONResponse({"detail": "Forbidden."}, 403)
    return await call_next(request)


@app.exception_handler(problems.NotFound)
async def not_found(_, exc):
    return JSONResponse({"detail": str(exc)}, 404)


@app.exception_handler(ToolError)
async def refused(_, exc):
    return JSONResponse({"detail": str(exc)}, 400)


@app.get("/api/problems")
def list_problems():
    return problems.listing()


def _detail(problem_id: str) -> dict:
    summary = next((p for p in problems.listing() if p["id"] == problem_id), None)
    if summary is None:
        raise problems.NotFound("No such problem.")
    return summary | {
        "statement": (problems.source_dir(problem_id) / "PROBLEM.md").read_text(),
        "files": problems.files(problem_id),
        "last_result": problems.state(problem_id).get("last_result"),
        "submission": problems.state(problem_id).get("submission"),
    }


@app.get("/api/problems/{problem_id}")
def open_problem(problem_id: str):
    problems.workspace(problem_id)
    return _detail(problem_id)


class StartBody(BaseModel):
    timed: bool


@app.post("/api/problems/{problem_id}/start")
def start_attempt(problem_id: str, body: StartBody):
    problems.start(problem_id, body.timed)
    return _detail(problem_id)


@app.post("/api/problems/{problem_id}/reset")
def reset_problem(problem_id: str):
    timed = not problems.state(problem_id).get("untimed", False)
    backend.stop()
    problems.reset(problem_id)
    problems.start(problem_id, timed)
    return _detail(problem_id)


@app.post("/api/problems/{problem_id}/run/cancel")
def cancel_run(problem_id: str):
    runner.cancel(problem_id)
    return {}


@app.get("/api/problems/{problem_id}/file")
def read_file(problem_id: str, path: str):
    return {"content": problems.read(problem_id, path)}


class FileBody(BaseModel):
    content: str = Field(max_length=400_000)


@app.put("/api/problems/{problem_id}/file")
def write_file(problem_id: str, path: str, body: FileBody):
    problems.write(problem_id, path, body.content)
    return {"files": problems.files(problem_id)}


@app.post("/api/problems/{problem_id}/file")
def create_file(problem_id: str, path: str):
    problems.create(problem_id, path)
    return {"files": problems.files(problem_id)}


@app.get("/api/problems/{problem_id}/search")
def search(problem_id: str, q: str):
    return {"matches": problems.search(problem_id, q)}


class NotesBody(BaseModel):
    content: str = Field(max_length=50_000)


class ModeBody(BaseModel):
    mode: Literal["guarded", "open"]


@app.put("/api/problems/{problem_id}/mode")
def set_mode(problem_id: str, body: ModeBody):
    problems.workspace(problem_id)
    problems.update_state(problem_id, mode=body.mode)
    return {"mode": body.mode}


@app.get("/api/problems/{problem_id}/notes")
def get_notes(problem_id: str):
    return {"content": problems.notes(problem_id)}


@app.put("/api/problems/{problem_id}/notes")
def put_notes(problem_id: str, body: NotesBody):
    problems.save_notes(problem_id, body.content)
    return {}


@app.post("/api/problems/{problem_id}/revert")
def revert_file(problem_id: str, path: str):
    problems.revert(problem_id, path)
    return {"files": problems.files(problem_id)}


def _testing(work):
    try:
        return work()
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(500, f"Could not set up the test environment:\n{exc}") from exc


@app.post("/api/problems/{problem_id}/run")
def run(problem_id: str):
    try:
        return _testing(lambda: runner.run_tests(problem_id))
    except HTTPException as exc:
        # A typo in the code already stops `migrate`; the terminal shows that like any other output.
        if isinstance(exc.__cause__, runner.CommandFailed):
            return {"ok": False, "console": runner.transcript(problem_id)}
        raise


@app.get("/api/problems/{problem_id}/run/output")
def run_output(problem_id: str):
    """Polled while a run is going, so the terminal fills in as the tests print."""
    return {"console": runner.transcript(problem_id)}


@app.post("/api/problems/{problem_id}/submit")
def submit(problem_id: str):
    _testing(lambda: submission.submit(problem_id))
    return _detail(problem_id)


class ChatBody(BaseModel):
    connection: Literal["claude", "codex", "anthropic", "openai"]
    model: str = Field(default="", max_length=200, pattern=r"^([A-Za-z0-9][A-Za-z0-9._:/\[\]-]*)?$")
    message: str = Field(min_length=1, max_length=4_000)
    open_file: str = Field(default="", max_length=300)


@app.get("/api/problems/{problem_id}/chat")
def chat_history(problem_id: str):
    return {"messages": assistant.history(problem_id)}


@app.delete("/api/problems/{problem_id}/chat")
def clear_chat(problem_id: str):
    assistant.clear(problem_id)
    return {"messages": []}


@app.post("/api/problems/{problem_id}/chat")
def chat(problem_id: str, body: ChatBody):
    problems.workspace(problem_id)
    events: queue.Queue = queue.Queue()

    def emit(tool, arguments):
        events.put({"type": "tool", "tool": tool, "target": str(arguments.get("path") or "")[:200]})

    def work():
        try:
            result = assistant.reply(
                problem_id, body.connection, body.model, body.message.strip(), body.open_file, emit,
            )
            events.put({"type": "reply", **result})
        except (agents.AgentError, providers.ProviderError) as exc:
            events.put({"type": "error", "message": str(exc)})
        except Exception as exc:  # the stream must always end with something readable
            events.put({"type": "error", "message": f"{type(exc).__name__}: {exc}"})
        finally:
            events.put(None)

    threading.Thread(target=work, daemon=True).start()

    def stream():
        while (event := events.get()) is not None:
            yield json.dumps(event) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson")


class SettingsBody(BaseModel):
    connection: Literal["claude", "codex", "anthropic", "openai"] | None = None
    models: dict[str, str] | None = None
    anthropic_api_key: str | None = None
    openai_api_key: str | None = None


@app.get("/api/settings")
def get_settings():
    return config.public_settings() | {
        "installed": {name: agents.installed(name) for name in ("claude", "codex")},
        "data_dir": str(config.DATA_DIR),
    }


@app.put("/api/settings")
def put_settings(body: SettingsBody):
    config.save_settings(body.model_dump(exclude_none=True))
    return get_settings()


@app.get("/api/models")
def models(connection: Literal["claude", "codex", "anthropic", "openai"]):
    if connection == "claude":
        return {"models": ["opus", "sonnet", "haiku", "fable"]}
    if connection == "codex":
        return {"models": agents.codex_models()}
    try:
        return {"models": providers.list_models(connection)}
    except providers.ProviderError as exc:
        return {"models": [], "error": str(exc)}


DIST = config.APP_DIR / "web" / "dist"
if DIST.is_dir():
    app.mount("/", StaticFiles(directory=DIST, html=True))
