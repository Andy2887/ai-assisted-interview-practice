"""API-key connections. One request, one reply: the models get no tools."""
import os

import anthropic
import httpx

from . import config

HTTP_TIMEOUT = 300


class ProviderError(Exception):
    pass


def openai_base() -> str:
    return os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")


def _anthropic_client():
    key = config.api_key("anthropic_api_key")
    if not key:
        raise ProviderError("Add an Anthropic API key in Settings.")
    return anthropic.Anthropic(api_key=key)


def run_anthropic(system: str, model: str, messages: list) -> str:
    try:
        with _anthropic_client().messages.stream(
            model=model, max_tokens=16000, system=system, messages=messages
        ) as stream:
            response = stream.get_final_message()
    except anthropic.APIError as exc:
        raise ProviderError(f"Anthropic API: {exc.message}") from exc
    if response.stop_reason == "refusal":
        return "The model declined to answer."
    return "".join(b.text for b in response.content if b.type == "text")


def _request(method: str, url: str, key: str, **kwargs) -> dict:
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    try:
        response = httpx.request(method, url, headers=headers, timeout=HTTP_TIMEOUT, **kwargs)
        response.raise_for_status()
        return response.json()
    except httpx.HTTPStatusError as exc:
        raise ProviderError(f"{exc.response.status_code} from {url}: {exc.response.text[:300]}") from exc
    except (httpx.HTTPError, ValueError) as exc:
        raise ProviderError(f"Could not reach {url} ({exc}). Is the server running?") from exc


def run_openai_compatible(base: str, key: str, system: str, model: str, messages: list) -> str:
    if not model:
        raise ProviderError("Pick a model first.")
    payload = {"model": model, "messages": [{"role": "system", "content": system}, *messages]}
    data = _request("POST", f"{base}/chat/completions", key, json=payload)
    try:
        return data["choices"][0]["message"].get("content") or ""
    except (KeyError, IndexError, TypeError) as exc:
        raise ProviderError("Unexpected response shape from the model server.") from exc


def list_models(connection: str) -> list:
    if connection == "anthropic":
        try:
            return [m.id for m in _anthropic_client().models.list()]
        except anthropic.APIError as exc:
            raise ProviderError(f"Anthropic API: {exc.message}") from exc
    key = config.api_key("openai_api_key")
    if not key:
        raise ProviderError("Add an OpenAI API key in Settings.")
    data = _request("GET", f"{openai_base()}/models", key)
    try:
        return sorted(m["id"] for m in data["data"])
    except (KeyError, TypeError) as exc:
        raise ProviderError("Unexpected model list from the server.") from exc
