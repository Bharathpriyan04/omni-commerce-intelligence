"""Create omni_commerce_db if needed, run Alembic migrations, and verify PKs/FKs/indexes."""

from __future__ import annotations

import sys
from pathlib import Path

from alembic import command
from alembic.config import Config
from psycopg2 import connect
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
from sqlalchemy import inspect

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.database import check_database_connection, engine  # noqa: E402


def ensure_database_exists() -> str:
    """Create the target PostgreSQL database if it does not already exist."""
    settings = get_settings()
    conn = connect(
        dbname="postgres",
        user=settings.postgres_user,
        password=settings.postgres_password,
        host=settings.postgres_host,
        port=settings.postgres_port,
    )
    conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (settings.postgres_db,))
            exists = cur.fetchone() is not None
            if not exists:
                # Database identifier validated to safe alphanumeric/underscore chars
                if not settings.postgres_db.replace("_", "").isalnum():
                    raise ValueError(f"Unsafe database name: {settings.postgres_db}")
                cur.execute(f'CREATE DATABASE "{settings.postgres_db}"')
                return f"Created database '{settings.postgres_db}'."
            return f"Database '{settings.postgres_db}' already exists."
    finally:
        conn.close()


def run_alembic_upgrade() -> None:
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    command.upgrade(alembic_cfg, "head")


def inspect_schema_details() -> dict[str, dict]:
    inspector = inspect(engine)
    summary: dict[str, dict] = {}
    for table_name in sorted(inspector.get_table_names()):
        pk = inspector.get_pk_constraint(table_name)
        fks = inspector.get_foreign_keys(table_name)
        indexes = inspector.get_indexes(table_name)
        summary[table_name] = {
            "primary_key": pk.get("constrained_columns", []),
            "foreign_keys": [
                {
                    "columns": fk["constrained_columns"],
                    "referred_table": fk["referred_table"],
                    "referred_columns": fk["referred_columns"],
                }
                for fk in fks
            ],
            "indexes": [idx["name"] for idx in indexes],
        }
    return summary


if __name__ == "__main__":
    print(ensure_database_exists())
    ok, msg = check_database_connection()
    print(msg)
    if not ok:
        sys.exit(1)
    run_alembic_upgrade()
    details = inspect_schema_details()
    print(f"Verified {len(details)} tables in PostgreSQL:")
    for tbl, info in details.items():
        print(
            f"- {tbl}: PK={info['primary_key']}, "
            f"FKs={len(info['foreign_keys'])}, Indexes={len(info['indexes'])}"
        )
