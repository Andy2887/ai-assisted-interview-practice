#!/bin/sh
# Start the app at http://127.0.0.1:8790. First run installs dependencies and builds the UI.
set -e
cd "$(dirname "$0")"
PORT="${IDE_PORT:-${PORT:-8790}}"
if [ ! -x .venv/bin/python ]; then
  python3 -m venv .venv
fi
.venv/bin/python -m pip install -q -r server/requirements.txt
if [ ! -d web/node_modules ]; then npm --prefix web ci; fi
npm --prefix web run build --silent
echo "Open http://127.0.0.1:$PORT"
IDE_PORT="$PORT" exec .venv/bin/python -m uvicorn server.app:app --host 127.0.0.1 --port "$PORT"
