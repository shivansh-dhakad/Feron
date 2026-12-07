from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Configuration read from the process environment, falling back to the repo-level .env."""

    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env", extra="ignore", case_sensitive=False
    )

    app_env: str = "development"
    log_level: str = "info"
    intelligence_host: str = "127.0.0.1"
    intelligence_port: int = Field(default=8000, ge=1, le=65535)
    redis_url: str
    qdrant_url: str
    qdrant_api_key: str | None = None
    health_probe_timeout_seconds: float = Field(default=2.0, gt=0)


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
