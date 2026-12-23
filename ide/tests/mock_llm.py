"""Fake Anthropic and OpenAI-compatible endpoints, for testing without a key.

Every request body is appended to $MOCK_LOG. Put MOCK_REPLY=<text> in the question to steer the
answer.
"""
import json
import os
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def plan(body: str) -> str:
    if edit := re.search(r"MOCK_EDIT=([\w./-]+)", body):
        return f'Changed it.\n<file path="{edit.group(1)}">\n```python\nX = 1\n```\n</file>'
    canned = re.search(r"MOCK_REPLY=([^\"\\<]+)", body)
    return canned.group(1) if canned else "Hello from the mock."


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, payload, content_type="application/json"):
        data = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_HEAD(self):
        self._send(b"")

    def do_GET(self):
        self._send({"data": [{"id": "mock-model", "type": "model", "display_name": "Mock",
                              "created_at": "2026-01-01T00:00:00Z"}], "has_more": False})

    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        body = json.loads(raw or "{}")
        if log := os.environ.get("MOCK_LOG"):
            with open(log, "a") as f:
                f.write(json.dumps({"path": self.path, "body": body}) + "\n")
        if "count_tokens" in self.path:
            return self._send({"input_tokens": 1})
        if "chat/completions" in self.path:
            return self._openai(raw, body)
        return self._anthropic(raw, body)

    def _openai(self, raw, body):
        self._send({"choices": [{"message": {"role": "assistant", "content": plan(raw)}}]})

    def _anthropic(self, raw, body):
        message = {"id": "msg_1", "type": "message", "role": "assistant", "model": body.get("model"),
                   "content": [], "stop_reason": None, "stop_sequence": None,
                   "usage": {"input_tokens": 1, "output_tokens": 1}}
        events = [
            {"type": "message_start", "message": message},
            {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}},
            {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": plan(raw)}},
            {"type": "content_block_stop", "index": 0},
            {"type": "message_delta", "delta": {"stop_reason": "end_turn", "stop_sequence": None},
             "usage": {"output_tokens": 1}},
            {"type": "message_stop"},
        ]
        stream = "".join(f"event: {e['type']}\ndata: {json.dumps(e)}\n\n" for e in events)
        self._send(stream.encode(), "text/event-stream")


def serve(port: int) -> ThreadingHTTPServer:
    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    serve(int(sys.argv[1]) if len(sys.argv) > 1 else 8799).serve_forever()
