"""Paths and local settings. Everything written lives under data/, which is gitignored."""
import json
import os
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent.parent
SERVER_DIR = APP_DIR / "server"
DATA_DIR = Path(os.environ.get("IDE_DATA_DIR", APP_DIR / "data")).resolve()
PRACTICE_REPO = Path(
    os.environ.get("PRACTICE_REPO", APP_DIR.parent)
).expanduser().resolve()
SETTINGS_FILE = DATA_DIR / "settings.json"

SECRET_KEYS = ("anthropic_api_key", "openai_api_key")
DEFAULTS = {
    "connection": "claude",
    "models": {"anthropic": "claude-opus-5-5", "openai": "", "claude": "", "codex": ""},
    "anthropic_api_key": "",
    "openai_api_key": "",
}


def load_settings() -> dict:
    settings = json.loads(json.dumps(DEFAULTS))
    if SETTINGS_FILE.exists():
        saved = json.loads(SETTINGS_FILE.read_text())
        settings["models"].update(saved.pop("models", {}))
        settings.update(saved)
    return settings


def save_settings(changes: dict) -> dict:
    settings = load_settings()
    settings["models"].update(changes.pop("models", None) or {})
    settings.update(changes)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    # Created 0600 so the keys are never world-readable, even briefly.
    fd = os.open(SETTINGS_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(settings, f, indent=2)
    os.chmod(SETTINGS_FILE, 0o600)
    return settings


def public_settings() -> dict:
    """Settings safe to send to the browser: keys become booleans."""
    settings = load_settings()
    for key in SECRET_KEYS:
        env = os.environ.get(key.upper(), "")
        saved = settings.pop(key)
        settings[f"has_{key}"] = bool(saved or env)
    return settings


def api_key(name: str) -> str:
    return load_settings()[name] or os.environ.get(name.upper(), "")
