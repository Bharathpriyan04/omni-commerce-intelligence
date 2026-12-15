"""Repeatable, non-destructive PostgreSQL & Neon seeding workflow.

Runs Alembic migrations to head, loads all 9 processed Olist CSVs idempotently,
refreshes mv_order_fact_summary, registers the 3 trained Joblib models, and
prints verified row counts without exposing database credentials.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def _ensure_remote_ssl(url: str) -> str:
    """Normalize PostgreSQL scheme and enforce sslmode=require for non-local hosts."""
    if url.startswith("postgres://"):
        url = "postgresql+psycopg2://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg2://" + url[len("postgresql://") :]

    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    is_local = host in ("", "localhost", "127.0.0.1", "postgres")
    query_params = dict(parse_qsl(parsed.query, keep_blank_values=True))
    if not is_local and "sslmode" not in query_params:
        query_params["sslmode"] = "require"
        parsed = parsed._replace(query=urlencode(query_params))
        return urlunparse(parsed)
    return url


def seed_target_database(database_url: str | None = None) -> dict[str, object]:
    """Run migrations, idempotent CSV load, MView refresh, and model registration."""
    if database_url:
        os.environ["DATABASE_URL"] = _ensure_remote_ssl(database_url.strip())
    elif os.getenv("DATABASE_URL", "").strip():
        os.environ["DATABASE_URL"] = _ensure_remote_ssl(os.environ["DATABASE_URL"].strip())

    from app.config import get_settings
    from app.services.db_loader import load_processed_data_to_postgres
    from app.utils.register_existing_models import register_existing_models_if_missing

    get_settings.cache_clear()
    settings = get_settings()
    target_url = _ensure_remote_ssl(settings.database_url)
    os.environ["DATABASE_URL"] = target_url
    get_settings.cache_clear()
    settings = get_settings()

    if not settings.processed_data_dir.exists():
        raise FileNotFoundError(
            f"Processed data directory not found: {settings.processed_data_dir}. "
            "Run data_processing.py first on raw Olist CSVs."
        )

    # 1. Apply schema & materialized view migrations safely (never drops existing data)
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    command.upgrade(alembic_cfg, "head")

    # 2. Load processed CSVs inside a single rollback-safe transaction
    target_engine = create_engine(settings.database_url, pool_pre_ping=True, future=True)
    try:
        load_result = load_processed_data_to_postgres(
            processed_dir=settings.processed_data_dir,
            report_dir=settings.reports_dir,
            raw_dir=settings.raw_data_dir if settings.raw_data_dir.exists() else None,
            sa_engine=target_engine,
        )

        # 3. Register existing trained Joblib models in model_metrics
        model_status = register_existing_models_if_missing(sa_engine=target_engine)

        # 4. Verify materialized view and active model count
        with target_engine.connect() as conn:
            mv_rows = int(conn.execute(text("SELECT COUNT(*) FROM mv_order_fact_summary")).scalar_one())
            active_models = int(
                conn.execute(text("SELECT COUNT(*) FROM model_metrics WHERE is_active = TRUE")).scalar_one()
            )
    finally:
        target_engine.dispose()

    parsed = urlparse(settings.database_url)
    return {
        "target_host": parsed.hostname or "unknown",
        "target_database": parsed.path.lstrip("/"),
        "already_imported": bool(load_result.get("already_imported")),
        "all_counts_match": bool(load_result.get("all_counts_match")),
        "total_orphan_rows": int(load_result.get("total_orphan_rows", -1)),
        "mv_order_fact_summary_rows": mv_rows,
        "active_models_registered": active_models,
        "model_registration": model_status,
        "table_reconciliation": load_result.get("reconciliation", []),
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Idempotently seed PostgreSQL / Neon with processed Olist data and ML metadata."
    )
    parser.add_argument(
        "--database-url",
        default=None,
        help="Target PostgreSQL connection string (defaults to DATABASE_URL env var or .env settings).",
    )
    args = parser.parse_args()

    result = seed_target_database(database_url=args.database_url)
    print(json.dumps(result, indent=2))
    if not result["all_counts_match"] or result["total_orphan_rows"] != 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
