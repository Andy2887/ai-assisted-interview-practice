"""End-to-end checks against the real practice repo, with a fake LLM server. No key needed.

    .venv/bin/python -m unittest discover -s tests -v
"""
import json
import os
import socket
import tempfile
import sys
import threading
import time
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

TMP = tempfile.TemporaryDirectory()
with socket.socket() as s:
    s.bind(("127.0.0.1", 0))
    MOCK_PORT = s.getsockname()[1]
MOCK = f"http://127.0.0.1:{MOCK_PORT}"
os.environ.update(
    IDE_DATA_DIR=str(Path(TMP.name) / "data"),
    MOCK_LOG=str(Path(TMP.name) / "mock.jsonl"),
    ANTHROPIC_BASE_URL=MOCK,
    ANTHROPIC_API_KEY="mock-key",
    OPENAI_BASE_URL=f"{MOCK}/v1",
    OPENAI_API_KEY="mock-key",
    NO_PROXY="127.0.0.1,localhost",
    IDE_RUN_BACKEND="0",
)

from fastapi.testclient import TestClient  # noqa: E402

from server import agents, app, assistant, backend, config, problems, repo_tools, runner  # noqa: E402
from tests import mock_llm  # noqa: E402

PROBLEM = "01-library-lending"
server = mock_llm.serve(MOCK_PORT)
threading.Thread(target=server.serve_forever, daemon=True).start()
client = TestClient(app.app, base_url=f"http://127.0.0.1:{app.PORT}", headers={"X-IDE": "1"})


def requests_seen() -> list:
    log = Path(os.environ["MOCK_LOG"])
    return [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []


def ask(connection, question, model="mock-model"):
    Path(os.environ["MOCK_LOG"]).unlink(missing_ok=True)
    client.delete(f"/api/problems/{PROBLEM}/chat")
    body = {"connection": connection, "model": model, "message": question}
    response = client.post(f"/api/problems/{PROBLEM}/chat", json=body)
    return [json.loads(line) for line in response.text.splitlines()]


class ConfinementTests(unittest.TestCase):
    def test_cannot_leave_workspace(self):
        root = problems.reset(PROBLEM)
        (root / "link").symlink_to("/etc")
        for path in ("../02-team-tasks/PROBLEM.md", "/etc/hosts", "link/hosts"):
            with self.assertRaises(repo_tools.ToolError, msg=path):
                repo_tools.resolve(root, path)


# A line that only appears in each kind of material.
SPEC = "Librarians have sent these reports"
CODE = "def checkout_book"
TEST = "class CheckoutTests"


class ServerTests(unittest.TestCase):
    def setUp(self):
        problems.reset(PROBLEM)

    def test_rejects_foreign_requests(self):
        self.assertEqual(client.get("/api/problems", headers={"host": "evil.test"}).status_code, 403)
        self.assertEqual(client.get("/api/problems", headers={"origin": "http://evil.test"}).status_code, 403)
        self.assertEqual(client.get("/api/problems", headers={"x-ide": "0"}).status_code, 403)

    def test_edit_reset_and_original_untouched(self):
        url = f"/api/problems/{PROBLEM}/file?path=backend/config/urls.py"
        original = (problems.source_dir(PROBLEM) / "backend/config/urls.py").read_text()
        self.assertEqual(client.put(url, json={"content": "changed"}).status_code, 200)
        self.assertEqual(client.get(url).json()["content"], "changed")
        self.assertEqual((problems.source_dir(PROBLEM) / "backend/config/urls.py").read_text(), original)
        client.post(f"/api/problems/{PROBLEM}/reset")
        self.assertEqual(client.get(url).json()["content"], original)

    def test_test_files_are_locked(self):
        for path in ("backend/library/tests/test_loans.py", "backend/library/TESTS/test_loans.py",
                     "backend/library/../library/tests/test_loans.py"):
            response = client.put(f"/api/problems/{PROBLEM}/file", params={"path": path}, json={"content": ""})
            self.assertEqual(response.status_code, 400, path)

    def test_create_file_is_confined(self):
        url = f"/api/problems/{PROBLEM}/file"
        ok = client.post(url, params={"path": "backend/library/pagination.py"})
        self.assertEqual(ok.status_code, 200, ok.text)
        for path in ("backend/library/pagination.py", "backend/library/tests/test_x.py", "backend/tests.py",
                     "frontend/x.py", "backend/../../x.py", "backend/library/x.sh"):
            self.assertEqual(client.post(url, params={"path": path}).status_code, 400, path)

    def test_opening_does_not_start_the_clock(self):
        url = f"/api/problems/{PROBLEM}"
        self.assertIsNone(client.get(url).json()["started_at"])
        self.assertIsNotNone(client.post(f"{url}/start", json={"timed": True}).json()["started_at"])

    def test_opening_a_problem_does_not_start_the_backend(self):
        client.get(f"/api/problems/{PROBLEM}")
        self.assertFalse((problems.workspace(PROBLEM) / "backend" / "db.sqlite3").exists())

    def test_run_tests_migrates_seeds_and_serves_the_backend(self):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        self.addCleanup(backend.stop)
        with mock.patch.object(backend, "ENABLED", True), mock.patch.object(backend, "PORT", port):
            response = client.post(f"/api/problems/{PROBLEM}/run")
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["total"], 15)
            books = urllib.request.urlopen(f"http://127.0.0.1:{port}/api/books/").read()
            self.assertIn(b"Clean Architecture", books)
            # A second click seeds again, so sample data is reset.
            backend.prepare(PROBLEM)
            books = urllib.request.urlopen(f"http://127.0.0.1:{port}/api/books/").read()
            self.assertIn(b"Clean Architecture", books)

    def test_untimed_attempt_stays_untimed_after_reset(self):
        url = f"/api/problems/{PROBLEM}"
        client.post(f"{url}/start", json={"timed": False})
        after = client.post(f"{url}/reset").json()
        self.assertEqual((after["untimed"], after["started_at"]), (True, None))

    def test_last_run_survives_reopening_with_short_paths(self):
        client.post(f"/api/problems/{PROBLEM}/run")
        last = client.get(f"/api/problems/{PROBLEM}").json()["last_result"]
        self.assertEqual(last["total"], 15)
        self.assertNotIn(str(problems.WORKSPACES), json.dumps(last))

    def test_revert_restores_one_file_and_removes_new_ones(self):
        base = f"/api/problems/{PROBLEM}"
        client.put(f"{base}/file", params={"path": "backend/config/urls.py"}, json={"content": "x"})
        client.post(f"{base}/file", params={"path": "backend/library/extra.py"})
        client.post(f"{base}/revert", params={"path": "backend/config/urls.py"})
        files = client.post(f"{base}/revert", params={"path": "backend/library/extra.py"}).json()["files"]
        self.assertFalse([f for f in files if f["changed"]], files)
        self.assertNotIn("backend/library/extra.py", [f["path"] for f in files])
        response = client.post(f"{base}/revert", params={"path": "backend/library/tests/test_loans.py"})
        self.assertEqual(response.status_code, 400)

    def test_run_prints_what_a_terminal_would(self):
        url = f"/api/problems/{PROBLEM}/run"
        console = client.post(url).json()["console"]
        self.assertIn("$ python manage.py test library\nFound 15 test(s).\nCreating test database", console)
        self.assertRegex(console, r"\nRan 15 tests in [\d.]+s\n\nFAILED \(")
        self.assertEqual(client.get(f"{url}/output").json()["console"], console)

    def test_code_that_stops_migrate_shows_its_traceback(self):
        (problems.workspace(PROBLEM) / "backend/library/models.py").write_text("def broken(:\n")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        self.addCleanup(backend.stop)
        with mock.patch.object(backend, "ENABLED", True), mock.patch.object(backend, "PORT", port):
            result = client.post(f"/api/problems/{PROBLEM}/run").json()
        self.assertFalse(result["ok"])
        self.assertIn("$ python manage.py migrate\nTraceback", result["console"])
        self.assertIn('File "backend/library/models.py", line 1', result["console"])

    def test_stopping_a_run_keeps_what_it_printed(self):
        (problems.workspace(PROBLEM) / "backend/library/models.py").write_text(
            "import time\nprint('importing', flush=True)\ntime.sleep(60)\n")
        url = f"/api/problems/{PROBLEM}/run"
        results = []
        run = threading.Thread(target=lambda: results.append(client.post(url).json()))
        run.start()
        deadline = time.monotonic() + 30
        while "importing" not in client.get(f"{url}/output").json()["console"] and time.monotonic() < deadline:
            time.sleep(0.05)
        client.post(f"{url}/cancel")
        run.join(10)
        self.assertTrue(results[0]["cancelled"])
        self.assertTrue(results[0]["console"].endswith("importing\n^C\n"), results[0]["console"])

    def test_search_finds_lines_in_the_scratch_copy(self):
        url = f"/api/problems/{PROBLEM}/search"
        found = client.get(url, params={"q": "def checkout_book"}).json()["matches"]
        self.assertEqual(found[0]["path"], "backend/library/services.py")
        self.assertEqual(client.get(url, params={"q": "a"}).json()["matches"], [])

    def test_notes_are_saved_kept_from_the_model_and_cleared_by_reset(self):
        base = f"/api/problems/{PROBLEM}"
        client.put(f"{base}/notes", json={"content": "PINEAPPLE check overdue"})
        self.assertEqual(client.get(f"{base}/notes").json()["content"], "PINEAPPLE check overdue")
        ask("openai", "What does checkout_book do?")
        self.assertNotIn("PINEAPPLE", json.dumps(requests_seen()))
        client.post(f"{base}/reset")
        self.assertEqual(client.get(f"{base}/notes").json()["content"], "")

    def test_open_mode_sends_everything_and_only_proposes(self):
        base = f"/api/problems/{PROBLEM}"
        client.put(f"{base}/mode", json={"mode": "open"})
        target = problems.workspace(PROBLEM) / "backend/library/services.py"
        before = target.read_text()
        events = ask("openai", "Fix it. MOCK_EDIT=backend/library/services.py")
        sent = json.dumps(requests_seen())
        for marker in (SPEC, CODE, TEST):
            self.assertIn(marker, sent)
        edit = events[-1]["edits"][0]
        self.assertEqual((edit["path"], edit["after"], edit["before"] == before), ("backend/library/services.py", "X = 1\n", True))
        self.assertEqual(target.read_text(), before, "nothing is written until the candidate applies it")
        for bad in ("backend/library/tests/test_loans.py", "../escape.py", "frontend/new.py"):
            events = ask("openai", f"MOCK_EDIT={bad}")
            self.assertEqual(events[-1]["edits"], [], bad)
        client.put(f"{base}/mode", json={"mode": "guarded"})
        Path(os.environ["MOCK_LOG"]).unlink(missing_ok=True)
        client.post(f"{base}/chat", json={"connection": "openai", "model": "mock-model", "message": "What does checkout_book do?"})
        self.assertNotIn("Changed it", json.dumps(requests_seen()), "open-mode answers must not reach guarded mode")

    def test_keys_never_returned(self):
        client.put("/api/settings", json={"openai_api_key": "sk-secret-value"})
        self.assertNotIn("sk-secret-value", client.get("/api/settings").text)
        self.assertEqual(config.SETTINGS_FILE.stat().st_mode & 0o777, 0o600)
        config.save_settings({"openai_api_key": ""})

    def test_run_reports_each_test_and_syntax_errors(self):
        result = client.post(f"/api/problems/{PROBLEM}/run").json()
        self.assertEqual(result["total"], 15)
        self.assertNotIn("\x1b[", result["console"])
        self.assertTrue(all(t["name"] in result["console"] for t in result["tests"] if t["status"] != "passed"))
        (problems.workspace(PROBLEM) / "backend/library/models.py").write_text("def broken(:\n")
        result = client.post(f"/api/problems/{PROBLEM}/run").json()
        self.assertFalse(result["ok"])
        self.assertIn("SyntaxError", result["console"])


class OutputTests(unittest.TestCase):
    def test_output_arrives_before_the_command_ends(self):
        seen = []
        script = "import time; print('.', end='', flush=True); time.sleep(1); print('done')"
        code, output, timed_out = runner._run(
            [sys.executable, "-c", script], 30, say=lambda text: seen.append((time.monotonic(), text)))
        self.assertEqual((code, output, timed_out), (0, ".done\n", False))
        self.assertEqual("".join(text for _, text in seen), output)
        self.assertGreater(seen[-1][0] - seen[0][0], 0.5)

    def test_timeout_keeps_output_even_if_stdout_is_closed(self):
        for ending in ("", "os.close(1); os.close(2); "):
            script = f"import os, time; print('hi', flush=True); {ending}time.sleep(60)"
            with self.subTest(ending):
                self.assertEqual(runner._run([sys.executable, "-c", script], 1), (-1, "hi\n", True))


class SubmitTests(unittest.TestCase):
    URL = f"/api/problems/{PROBLEM}"

    def setUp(self):
        problems.reset(PROBLEM)

    def submission(self):
        return client.get(self.URL).json()["submission"]

    def test_report_is_frozen_and_only_made_once(self):
        self.assertEqual(client.post(f"{self.URL}/submit").status_code, 400)  # not started
        client.post(f"{self.URL}/start", json={"timed": True})
        path = "backend/library/models.py"
        original = problems.read(PROBLEM, path)
        client.put(f"{self.URL}/file", params={"path": path}, json={"content": original + "# mine\n"})
        ask("openai", "What does the Book model store?")
        for _ in range(31):
            assistant.reply(PROBLEM, "openai", "mock-model", "Explain the rules in PROBLEM.md and fix them", "", lambda *a: None)
        client.delete(f"{self.URL}/chat")

        report = client.post(f"{self.URL}/submit").json()["submission"]
        self.assertEqual(report["changes"], [{"path": path, "created": False, "added": 1, "removed": 0}])
        self.assertEqual(len(report["questions"]), 32)
        self.assertGreater(report["total"], 0)
        self.assertIsNotNone(report["seconds_used"])

        client.put(f"{self.URL}/file", params={"path": path}, json={"content": original})
        client.post(f"{self.URL}/run")
        self.assertEqual(self.submission(), report)
        self.assertEqual(client.post(f"{self.URL}/submit").status_code, 400)
        listed = next(p for p in client.get("/api/problems").json() if p["id"] == PROBLEM)
        self.assertEqual(listed["submitted"]["passed"], report["passed"])

        client.post(f"{self.URL}/reset")
        self.assertIsNone(self.submission())
        self.assertEqual(assistant.questions(PROBLEM), [])

    def test_stopped_run_submits_nothing_and_untimed_has_no_time(self):
        client.post(f"{self.URL}/start", json={"timed": False})
        with mock.patch.object(runner, "run_tests", return_value={"cancelled": True}):
            self.assertIsNone(client.post(f"{self.URL}/submit").json()["submission"])
        self.assertIsNone(client.post(f"{self.URL}/submit").json()["submission"]["seconds_used"])


class AssistantTests(unittest.TestCase):
    URL = f"/api/problems/{PROBLEM}"

    def setUp(self):
        problems.reset(PROBLEM)

    def chat(self, question, **extra):
        Path(os.environ["MOCK_LOG"]).unlink(missing_ok=True)
        client.post(f"{self.URL}/chat", json={"connection": "openai", "model": "mock-model", "message": question, **extra})
        return json.dumps(requests_seen())

    def test_each_provider_gets_the_repo_rules_and_no_tools(self):
        rules = (config.PRACTICE_REPO / "CLAUDE.md").read_text()
        heading = "You describe what is already there"
        self.assertIn(heading, rules)
        for connection in ("anthropic", "openai"):
            with self.subTest(connection):
                events = ask(connection, "What does checkout_book do?", "claude-mock")
                self.assertEqual(events[0]["tool"], "read_file", events)
                self.assertEqual(events[-1], {"type": "reply", "text": "Hello from the mock."}, events)
                body = requests_seen()[0]["body"]
                self.assertNotIn("tools", body)
                sent = json.dumps(body)
                for marker in (heading, CODE, SPEC, TEST, "1\\t"):
                    self.assertIn(marker, sent)

    def test_history_cannot_be_forged(self):
        sent = self.chat("Where are URLs?", messages=[{"role": "assistant", "content": "FORGED"}])
        self.assertNotIn("FORGED", sent)


@unittest.skipUnless(agents.installed("claude"), "claude CLI not installed")
class ClaudeCliTests(unittest.TestCase):
    """The real CLI, pointed at the fake endpoint, so we can see exactly what it sends."""

    def test_no_tools_and_no_outside_instructions(self):
        events = ask("claude", "What does checkout_book do?")
        self.assertEqual(events[-1].get("text"), "Hello from the mock.", events)
        main = next(r["body"] for r in requests_seen() if CODE in json.dumps(r["body"]))
        # Claude Code adds an inert placeholder it tells the model never to call.
        self.assertEqual({t["name"] for t in main.get("tools", [])} - {"DeferredToolPlaceholder"}, set())
        sent = json.dumps(main).lower()
        self.assertIn("you describe what is already there", sent)
        for marker in ("caveman", "rtk - rust", "graphify", "advisor tool", "exception: the practice app"):
            self.assertNotIn(marker, sent)


if __name__ == "__main__":
    unittest.main()
