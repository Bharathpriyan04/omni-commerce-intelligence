#!/usr/bin/env sh
set -eu

echo "[entrypoint] Waiting for PostgreSQL at ${POSTGRES_HOST:-postgres}:${POSTGRES_PORT:-5432}..."
python - <<'PY'
import os
import time
import psycopg2

host = os.getenv("POSTGRES_HOST", "postgres")
port = int(os.getenv("POSTGRES_PORT", "5432"))
db = os.getenv("POSTGRES_DB", "omni_commerce_db")
user = os.getenv("POSTGRES_USER", "postgres")
password = os.getenv("POSTGRES_PASSWORD", "")

for attempt in range(1, 31):
    try:
        conn = psycopg2.connect(host=host, port=port, dbname=db, user=user, password=password, connect_timeout=3)
        conn.close()
        print(f"[entrypoint] PostgreSQL reachable (attempt {attempt}).")
        break
    except Exception as exc:
        print(f"[entrypoint] Waiting for PostgreSQL ({attempt}/30): {type(exc).__name__}")
        time.sleep(2)
else:
    raise SystemExit("[entrypoint] PostgreSQL did not become reachable in time.")
PY

echo "[entrypoint] Applying Alembic migrations safely (idempotent)..."
alembic upgrade head

echo "[entrypoint] Starting application command..."
exec "$@"
