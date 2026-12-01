import os
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings with safe defaults so no .env file is required."""

    app_name: str = "BazaarBol"
    app_version: str = "0.1.0"
    app_description: str = (
        "Voice-first AI kitchen and grocery companion API for students, "
        "hostel residents, PG residents, and roommates."
    )
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    cors_origins: str = (
        "http://localhost:3000,http://localhost:5173,"
        "http://127.0.0.1:3000,http://127.0.0.1:5173"
    )
    cors_origin_regex: str | None = r"https://[a-zA-Z0-9.-]+\.vercel\.app"
    database_url: str | None = None
    database_path: str = os.path.join("data", "bazaarbol.db")

    # Groq AI configuration (optional at startup; required only for AI planning endpoints)
    groq_api_key: str | None = None
    groq_model: str = "openai/gpt-oss-120b"
    groq_api_base: str = "https://api.groq.com/openai/v1"
    groq_timeout_seconds: float = 45.0
    groq_max_retries: int = 2

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def effective_cors_origin_regex(self) -> str | None:
        """Return non-empty CORS origin regex, or None if explicitly disabled."""
        if not self.cors_origin_regex:
            return None
        stripped = self.cors_origin_regex.strip()
        return stripped or None

    @property
    def effective_database_url(self) -> str:
        """Resolve SQLAlchemy database URL from DATABASE_URL or DATABASE_PATH."""
        if self.database_url and self.database_url.strip():
            return self.database_url.strip()
        db_posix = Path(self.database_path).as_posix()
        if db_posix.startswith("/"):
            return f"sqlite:///{db_posix}"
        return f"sqlite:///{db_posix}"

    @property
    def is_groq_configured(self) -> bool:
        """Return True when a non-placeholder Groq API key is present."""
        if not self.groq_api_key:
            return False
        stripped = self.groq_api_key.strip()
        return bool(stripped) and not stripped.startswith("your_")


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
