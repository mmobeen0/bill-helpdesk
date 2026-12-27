"""Application settings loaded from the environment and `.env`."""

from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

SERVER_DIR = Path(__file__).resolve().parent.parent
SOURCE_DIR = SERVER_DIR.parent
CHALLENGE_DIR = SOURCE_DIR / "Challenge - 002" / "test"
DEFAULT_MODEL = "gemini-3.5-flash-lite"


class Settings(BaseSettings):
    """Runtime configuration."""

    model_config = SettingsConfigDict(
        env_file=(SOURCE_DIR / ".env", SERVER_DIR / ".env"), extra="ignore"
    )

    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: str = ""
    gemini_rpm: int = 15
    gemini_rpd: int = 500
    gemini_timeout_seconds: float = 20
    gemini_max_retries: int = 3
    ocr_device: str = "gpu:0"
    ocr_orientation: bool = True
    ocr_unwarping: bool = False
    ocr_chart_recognition: bool = True
    data_dir: Path = SERVER_DIR / "data"
    output_dir: Path = SOURCE_DIR.parent / "output"
    templates_dir: Path = CHALLENGE_DIR / "csv"
    bills_dir: Path = CHALLENGE_DIR / "bills"
    max_upload_mb: int = 15
    max_pdf_pages: int = 5
    cors_origins: list[str] = ["http://localhost:5173"]


@lru_cache
def get_settings() -> Settings:
    """Return the cached settings."""
    return Settings()
