"""Readiness endpoint."""

from fastapi import APIRouter

from app.api.deps import ServicesDep
from app.config import DEFAULT_MODEL
from app.errors import MissingApiKeyError
from app.schemas.api import Health

router = APIRouter()


@router.get("/health")
def handle_health(services: ServicesDep) -> Health:
    """Report model, key and quota state."""
    try:
        key_present, model = bool(services.llm.api_key), services.llm.model
    except MissingApiKeyError:
        key_present, model = False, DEFAULT_MODEL
    return Health(
        ocr_loaded=bool(getattr(services.engine, "loaded", True)),
        api_key_present=key_present,
        model=model,
        requests_left_today=services.llm.limiter.remaining_today(),
    )
