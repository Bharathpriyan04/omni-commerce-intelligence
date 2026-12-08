"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote_plus

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env")


def _normalize_postgres_url(url: str) -> str:
    """Normalize Render/Heroku postgres:// or postgresql:// URLs to SQLAlchemy psycopg2."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://") :]
    return url


class Settings:
    """Central configuration object."""

    def __init__(self) -> None:
        self.app_name: str = "Omni-Commerce Intelligence API"
        self.app_version: str = "1.0.0"
        self.app_env: str = os.getenv("APP_ENV", "development")
        self.postgres_host: str = os.getenv("POSTGRES_HOST", "localhost")
        self.postgres_port: int = int(os.getenv("POSTGRES_PORT", "5432"))
        self.postgres_db: str = os.getenv("POSTGRES_DB", "omni_commerce_db")
        self.postgres_user: str = os.getenv("POSTGRES_USER", "postgres")
        self.postgres_password: str = os.getenv("POSTGRES_PASSWORD", "")

        explicit_url = os.getenv("DATABASE_URL", "").strip()
        if explicit_url:
            self.database_url = _normalize_postgres_url(explicit_url)
        else:
            pwd_part = f":{quote_plus(self.postgres_password)}" if self.postgres_password else ""
            self.database_url = (
                f"postgresql+psycopg2://{self.postgres_user}{pwd_part}"
                f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
            )

        raw_cors = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000")
        origins = [o.strip() for o in raw_cors.split(",") if o.strip()]

        # Support Render Blueprint fromService host injection cleanly
        frontend_host = os.getenv("FRONTEND_HOST", "").strip()
        if frontend_host:
            origin = frontend_host if frontend_host.startswith("http") else f"https://{frontend_host}"
            if origin not in origins:
                origins.append(origin)
        self.cors_origins: list[str] = origins

        self.raw_data_dir: Path = Path(os.getenv("RAW_DATA_DIR") or (PROJECT_ROOT / "datasets" / "raw"))
        self.processed_data_dir: Path = Path(
            os.getenv("PROCESSED_DATA_DIR") or (PROJECT_ROOT / "datasets" / "processed")
        )
        self.trained_models_dir: Path = Path(
            os.getenv("TRAINED_MODELS_DIR") or (PROJECT_ROOT / "trained_models")
        )
        self.reports_dir: Path = Path(os.getenv("REPORTS_DIR") or (PROJECT_ROOT / "reports"))
        self.max_upload_size_mb: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "200"))


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
