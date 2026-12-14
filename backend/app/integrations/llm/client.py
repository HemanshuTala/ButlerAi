"""Provider-independent LLM integration (Groq, OpenAI, Gemini) with structured JSON output."""

from __future__ import annotations

import json
from typing import Any, Callable

import httpx

from app.core.config import Settings


class LLMIntegrationError(Exception):
    """Raised when the LLM provider is unavailable, times out, or returns invalid JSON."""


EXTRACTION_SYSTEM_PROMPT = """You are a hotel housekeeping operations AI assistant.
Parse a guest's free-text message into structured housekeeping actions.

Strict rules:
1. Only set "room_number" if the room is explicitly mentioned in the message or provided in hint_room_number, AND it exists in valid_rooms. Never invent or guess a room number.
2. Each extracted item in "requests" must use one of these exact "type" values:
   - "deliver_towels": extra towels/linens delivery
   - "deliver_item": pillows, toiletries, water, coffee, iron, crib, etc.
   - "skip_cleaning": skip housekeeping / do not disturb today
   - "extra_cleaning": request extra cleaning / room refresh
   - "maintenance_note": broken AC, leak, bulb, TV, lock issue
   - "room_note": general preference or informational note
3. Set "quantity" as an integer (1-20) when a count is requested (or 1-2 default only if clear, else null).
4. Set "requires_review": true and provide "reason" if:
   - No room number can be determined from either message or hint_room_number
   - The mentioned room number is not in valid_rooms
   - The message is vague, ambiguous, gibberish, or unsafe
5. Output ONLY a JSON object matching this exact schema:
{
  "room_number": string | null,
  "requests": [
    {
      "type": "deliver_towels" | "deliver_item" | "skip_cleaning" | "extra_cleaning" | "maintenance_note" | "room_note",
      "quantity": number | null,
      "details": string,
      "priority": "high" | "normal" | "low"
    }
  ],
  "requires_review": boolean,
  "confidence": number,
  "reason": string | null
}
"""


def _parse_json_payload(raw_content: str) -> dict[str, Any]:
    text = raw_content.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if len(lines) >= 3:
            text = "\n".join(lines[1:-1]).strip()
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise LLMIntegrationError(f"LLM returned malformed JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise LLMIntegrationError("LLM output must be a JSON object.")
    return data


def _build_user_prompt(message: str, hint_room: str | None, valid_rooms: list[str]) -> str:
    return json.dumps(
        {
            "valid_rooms": valid_rooms,
            "hint_room_number": hint_room,
            "guest_message": message,
        }
    )


def _call_openai_compatible(
    *,
    provider_name: str,
    endpoint: str,
    api_key: str,
    model: str,
    message: str,
    hint_room: str | None,
    valid_rooms: list[str],
    timeout: float,
) -> tuple[str, dict[str, Any]]:
    try:
        resp = httpx.post(
            endpoint,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "temperature": 0.1,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": EXTRACTION_SYSTEM_PROMPT},
                    {"role": "user", "content": _build_user_prompt(message, hint_room, valid_rooms)},
                ],
            },
            timeout=timeout,
        )
        resp.raise_for_status()
        payload = resp.json()
        content = payload["choices"][0]["message"]["content"]
        return provider_name, _parse_json_payload(content)
    except httpx.HTTPError as exc:
        raise LLMIntegrationError(f"{provider_name} API request failed: {exc}") from exc
    except (KeyError, IndexError, TypeError) as exc:
        raise LLMIntegrationError(f"Unexpected {provider_name} response shape: {exc}") from exc


def _call_gemini(
    *,
    api_key: str,
    model: str,
    message: str,
    hint_room: str | None,
    valid_rooms: list[str],
    timeout: float,
) -> tuple[str, dict[str, Any]]:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={api_key}"
    )
    try:
        resp = httpx.post(
            url,
            json={
                "systemInstruction": {"parts": [{"text": EXTRACTION_SYSTEM_PROMPT}]},
                "contents": [
                    {"role": "user", "parts": [{"text": _build_user_prompt(message, hint_room, valid_rooms)}]}
                ],
                "generationConfig": {
                    "temperature": 0.1,
                    "responseMimeType": "application/json",
                },
            },
            timeout=timeout,
        )
        resp.raise_for_status()
        payload = resp.json()
        content = payload["candidates"][0]["content"]["parts"][0]["text"]
        return "gemini", _parse_json_payload(content)
    except httpx.HTTPError as exc:
        raise LLMIntegrationError(f"Gemini API request failed: {exc}") from exc
    except (KeyError, IndexError, TypeError) as exc:
        raise LLMIntegrationError(f"Unexpected Gemini response shape: {exc}") from exc


def extract_guest_request(
    message: str,
    hint_room: str | None,
    valid_rooms: list[str],
    settings: Settings,
) -> tuple[str, dict[str, Any]]:
    provider = settings.llm_provider.strip().lower()

    if provider == "groq" or (provider == "auto" and settings.groq_api_key):
        if not settings.groq_api_key:
            raise LLMIntegrationError("GROQ_API_KEY is not configured.")
        return _call_openai_compatible(
            provider_name="groq",
            endpoint="https://api.groq.com/openai/v1/chat/completions",
            api_key=settings.groq_api_key,
            model=settings.groq_model,
            message=message,
            hint_room=hint_room,
            valid_rooms=valid_rooms,
            timeout=settings.llm_timeout_seconds,
        )

    if provider == "openai" or (provider == "auto" and settings.openai_api_key):
        if not settings.openai_api_key:
            raise LLMIntegrationError("OPENAI_API_KEY is not configured.")
        return _call_openai_compatible(
            provider_name="openai",
            endpoint="https://api.openai.com/v1/chat/completions",
            api_key=settings.openai_api_key,
            model=settings.openai_model,
            message=message,
            hint_room=hint_room,
            valid_rooms=valid_rooms,
            timeout=settings.llm_timeout_seconds,
        )

    if provider == "gemini" or (provider == "auto" and settings.gemini_api_key):
        if not settings.gemini_api_key:
            raise LLMIntegrationError("GEMINI_API_KEY is not configured.")
        return _call_gemini(
            api_key=settings.gemini_api_key,
            model=settings.gemini_model,
            message=message,
            hint_room=hint_room,
            valid_rooms=valid_rooms,
            timeout=settings.llm_timeout_seconds,
        )

    raise LLMIntegrationError("No LLM API key configured for guest request parsing.")


LLMExtractorFn = Callable[[str, str | None, list[str], Settings], tuple[str, dict[str, Any]]]
