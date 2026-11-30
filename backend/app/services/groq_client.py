import json
import logging
import re
import time
from typing import Any, TypeVar

import httpx
from fastapi import HTTPException, status
from pydantic import BaseModel, ValidationError

from app.core.config import Settings, get_settings

logger = logging.getLogger("bazaarbol.groq")

TModel = TypeVar("TModel", bound=BaseModel)


def _strip_json_fences(raw_text: str) -> str:
    """Extract raw JSON from optional markdown code fences."""
    cleaned = raw_text.strip()
    fence_match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        return fence_match.group(1).strip()
    return cleaned


def _extract_groq_error_message(response: httpx.Response) -> str | None:
    """Safely extract provider error message while redacting any API key patterns."""
    try:
        payload = response.json()
        msg = payload.get("error", {}).get("message")
        if isinstance(msg, str) and msg.strip():
            return re.sub(r"gsk_[A-Za-z0-9_]+", "[REDACTED]", msg.strip())
    except ValueError:
        pass
    return None


class GroqClient:
    """Reliable HTTP client for Groq Chat Completions with structured JSON validation."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def ensure_configured(self) -> None:
        """Raise 503 if GROQ_API_KEY is missing or still set to a placeholder."""
        if not self.settings.is_groq_configured:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    "AI meal planning is unavailable because GROQ_API_KEY is not configured. "
                    "Set GROQ_API_KEY in your backend environment or .env file and restart the backend."
                ),
            )

    def _post_chat_completion(self, messages: list[dict[str, str]]) -> str:
        """Send a single chat completion request to Groq and return assistant content."""
        self.ensure_configured()

        base_url = self.settings.groq_api_base.rstrip("/")
        url = f"{base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.settings.groq_api_key.strip()}",  # type: ignore[union-attr]
            "Content-Type": "application/json",
        }
        payload: dict[str, Any] = {
            "model": self.settings.groq_model,
            "messages": messages,
            "temperature": 0.2,
            "max_completion_tokens": 4500,
            "response_format": {"type": "json_object"},
        }
        if "gpt-oss" in self.settings.groq_model.lower():
            payload["reasoning_effort"] = "low"

        try:
            with httpx.Client(timeout=self.settings.groq_timeout_seconds) as client:
                response = client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            logger.warning("Groq API request timed out: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Groq AI request timed out. Please retry in a moment.",
            ) from exc
        except httpx.RequestError as exc:
            logger.warning("Groq API connection error: %s", type(exc).__name__)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unable to connect to Groq AI service. Check network connectivity and retry.",
            ) from exc

        if response.status_code in (401, 403):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Groq API authentication failed. Verify GROQ_API_KEY and GROQ_MODEL configuration.",
            )
        if response.status_code == 429:
            retry_after_raw = response.headers.get("retry-after")
            try:
                retry_delay = min(max(float(retry_after_raw or 5.0), 1.0), 20.0)
            except ValueError:
                retry_delay = 5.0
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Groq AI rate limit reached. Please wait a moment and try again.",
                headers={"Retry-After": str(retry_delay)},
            )
        if response.status_code in (400, 404):
            provider_msg = _extract_groq_error_message(response)
            logger.warning("Groq API %s error: %s", response.status_code, provider_msg)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Groq rejected the request ({response.status_code}): {provider_msg}"
                    if provider_msg
                    else f"Groq AI service returned HTTP {response.status_code}. Check GROQ_MODEL."
                ),
            )
        if response.status_code >= 500:
            provider_msg = _extract_groq_error_message(response)
            logger.warning("Groq API server error %s: %s", response.status_code, provider_msg)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=(
                    f"Groq AI service returned HTTP {response.status_code}: {provider_msg}"
                    if provider_msg
                    else f"Groq AI service returned HTTP {response.status_code}. Please retry."
                ),
            )

        try:
            body = response.json()
            choice = body["choices"][0]
            content = choice["message"].get("content")
            finish_reason = choice.get("finish_reason")
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Groq AI returned an unexpected response envelope.",
            ) from exc

        if finish_reason == "length":
            logger.warning("Groq AI output truncated due to token limit")
        if not isinstance(content, str) or not content.strip():
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Groq AI returned an empty response.",
            )
        return content

    def complete_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema_model: type[TModel],
    ) -> TModel:
        """Call Groq and validate JSON against a Pydantic model with limited retries."""
        messages: list[dict[str, str]] = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]

        max_attempts = max(1, 1 + self.settings.groq_max_retries)

        for attempt in range(1, max_attempts + 1):
            try:
                raw_content = self._post_chat_completion(messages)
            except HTTPException as exc:
                # Only retry transient timeouts, 429s, or 5xx errors; fail fast on 400/404/503
                if exc.status_code in (429, 502, 504) and attempt < max_attempts:
                    if exc.status_code == 429:
                        delay_raw = (exc.headers or {}).get("Retry-After", "5.0")
                        time.sleep(min(float(delay_raw), 20.0))
                    continue
                raise

            cleaned = _strip_json_fences(raw_content)
            try:
                parsed = json.loads(cleaned)
                return schema_model.model_validate(parsed)
            except (json.JSONDecodeError, ValidationError) as exc:
                logger.warning(
                    "Groq JSON validation failed on attempt %s/%s: %s",
                    attempt,
                    max_attempts,
                    exc,
                )
                if attempt < max_attempts:
                    messages.append({"role": "assistant", "content": raw_content})
                    messages.append(
                        {
                            "role": "user",
                            "content": (
                                "Your previous JSON did not satisfy the required schema. "
                                f"Fix these exact errors and return ONLY valid JSON:\n{exc}"
                            ),
                        }
                    )

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=(
                "AI generated malformed or incomplete planning data after retries. "
                "Your existing session data was preserved. Please try again."
            ),
        )
