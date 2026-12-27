"""The single gateway for every Gemini request."""

import importlib
import logging
import threading
import time
from collections.abc import Callable
from pathlib import Path

import httpx
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.config import DEFAULT_MODEL, Settings
from app.errors import MissingApiKeyError, ModelError, RateLimitError
from app.services.rate_limit import RateLimiter

logger = logging.getLogger(__name__)
RETRYABLE_CODES = {429, 500, 502, 503, 504}


def _transport_errors() -> tuple[type[Exception], ...]:
    """google-genai may use either httpx or its httpx2 fork."""
    found: list[type[Exception]] = [httpx.TransportError]
    try:
        found.append(importlib.import_module("httpx2").TransportError)
    except ImportError:
        pass
    return tuple(found)


TRANSPORT_ERRORS = _transport_errors()


class GeminiGateway:
    """Rate limited, retried access to Gemini."""

    def __init__(self, settings: Settings, limiter: RateLimiter | None = None) -> None:
        self.settings = settings
        self.limiter = limiter or RateLimiter(
            settings.gemini_rpm, settings.gemini_rpd, settings.data_dir / "quota.json"
        )
        self._client: genai.Client | None = None
        self._model: str | None = None
        self._lock = threading.Lock()

    @property
    def api_key(self) -> str:
        """The configured API key."""
        key = self.settings.gemini_api_key.get_secret_value().strip()
        if not key:
            raise MissingApiKeyError("GEMINI_API_KEY is not set in .env.")
        return key

    @property
    def http_options(self) -> types.HttpOptions:
        """Per-request timeout; the SDK expects milliseconds."""
        timeout_ms = int(self.settings.gemini_timeout_seconds * 1000)
        return types.HttpOptions(timeout=timeout_ms)

    api_errors: tuple[type[Exception], ...] = (errors.APIError,)

    @property
    def client(self) -> genai.Client:
        """The shared SDK client."""
        if self._client is None:
            self._client = genai.Client(
                api_key=self.api_key, http_options=self.http_options
            )
        return self._client

    @property
    def model(self) -> str:
        """`GEMINI_MODEL` when set and valid, otherwise the default."""
        with self._lock:
            if self._model is None:
                self._model = self._resolve_model()
            return self._model

    def _resolve_model(self) -> str:
        requested = self.settings.gemini_model.strip()
        if not requested or requested == DEFAULT_MODEL:
            return DEFAULT_MODEL
        try:
            self.client.models.get(model=requested)
        except errors.ClientError as error:
            if error.code in {400, 404}:
                logger.warning(
                    "GEMINI_MODEL %r is not valid; using %s", requested, DEFAULT_MODEL
                )
                return DEFAULT_MODEL
            logger.warning("Could not verify GEMINI_MODEL: %s", error.message)
        except (errors.APIError, *TRANSPORT_ERRORS) as error:
            logger.warning("Could not verify GEMINI_MODEL: %s", error)
        return requested

    def call[T](self, request: Callable[[], T]) -> T:
        """Run one request under the rate limit, retrying transient failures."""
        attempts = self.settings.gemini_max_retries + 1
        for attempt in range(1, attempts + 1):
            self.limiter.acquire()
            try:
                return request()
            except errors.APIError as error:
                daily = error.code == 429 and "PerDay" in str(error)
                if daily or error.code not in RETRYABLE_CODES or attempt == attempts:
                    raise _to_app_error(error) from error
                logger.warning("Gemini returned %s; retrying", error.code)
            except TRANSPORT_ERRORS as error:
                if attempt == attempts:
                    raise ModelError(f"Gemini did not respond: {error!r}") from error
                logger.warning("Gemini request failed (%r); retrying", error)
            time.sleep(2**attempt)
        raise ModelError("Gemini request failed.")

    def generate[M: BaseModel](
        self,
        schema: type[M],
        instructions: str,
        text: str,
        images: list[Path] | None = None,
    ) -> M:
        """Return structured output for the prompt text and page images."""
        parts = [
            types.Part.from_bytes(data=path.read_bytes(), mime_type="image/png")
            for path in images or []
        ]
        parts.append(types.Part.from_text(text=text))
        config = types.GenerateContentConfig(
            system_instruction=instructions,
            response_mime_type="application/json",
            response_schema=schema,
            temperature=0,
        )
        model = self.model
        response = self.call(
            lambda: self.client.models.generate_content(
                model=model,
                contents=[types.Content(role="user", parts=parts)],
                config=config,
            )
        )
        try:
            return schema.model_validate_json(response.text or "")
        except ValidationError as error:
            raise ModelError("Gemini returned output in the wrong shape.") from error


def _to_app_error(error: errors.APIError) -> ModelError | RateLimitError:
    if error.code == 429:
        return RateLimitError(f"Gemini rate limit reached: {error.message}")
    return ModelError(f"Gemini error {error.code}: {error.message}")
