"""Phase 4 transactional, idempotent PostgreSQL loader for processed Olist CSVs."""

from __future__ import annotations

import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd
from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.database import engine  # noqa: E402
from app.services.data_processing import compute_raw_files_sha256  # noqa: E402


TABLE_LOAD_ORDER: list[dict[str, Any]] = [
    {
        "table": "product_categories",
        "csv": "product_categories.csv",
        "columns": ["product_category_name", "product_category_name_english"],
        "pk": ["product_category_name"],
    },
    {
        "table": "geolocation",
        "csv": "geolocation.csv",
        "columns": [
            "geolocation_zip_code_prefix",
            "geolocation_lat",
            "geolocation_lng",
            "geolocation_city",
            "geolocation_state",
            "sample_count",
        ],
        "pk": ["geolocation_zip_code_prefix"],
    },
    {
        "table": "customers",
        "csv": "customers.csv",
        "columns": [
            "customer_id",
            "customer_unique_id",
            "customer_zip_code_prefix",
            "customer_city",
            "customer_state",
        ],
        "pk": ["customer_id"],
    },
    {
        "table": "sellers",
        "csv": "sellers.csv",
        "columns": [
            "seller_id",
            "seller_zip_code_prefix",
            "seller_city",
            "seller_state",
        ],
        "pk": ["seller_id"],
    },
    {
        "table": "products",
        "csv": "products.csv",
        "columns": [
            "product_id",
            "product_category_name",
            "product_name_length",
            "product_description_length",
            "product_photos_qty",
            "product_weight_g",
            "product_length_cm",
            "product_height_cm",
            "product_width_cm",
        ],
        "pk": ["product_id"],
    },
    {
        "table": "orders",
        "csv": "orders.csv",
        "columns": [
            "order_id",
            "customer_id",
            "order_status",
            "order_purchase_timestamp",
            "order_approved_at",
            "order_delivered_carrier_date",
            "order_delivered_customer_date",
            "order_estimated_delivery_date",
        ],
        "pk": ["order_id"],
        "attach_import_batch_id": True,
    },
    {
        "table": "order_items",
        "csv": "order_items.csv",
        "columns": [
            "order_id",
            "order_item_id",
            "product_id",
            "seller_id",
            "shipping_limit_date",
            "price",
            "freight_value",
        ],
        "pk": ["order_id", "order_item_id"],
    },
    {
        "table": "payments",
        "csv": "payments.csv",
        "columns": [
            "order_id",
            "payment_sequential",
            "payment_type",
            "payment_installments",
            "payment_value",
        ],
        "pk": ["order_id", "payment_sequential"],
    },
    {
        "table": "reviews",
        "csv": "reviews.csv",
        "columns": [
            "review_id",
            "order_id",
            "review_score",
            "review_comment_title",
            "review_comment_message",
            "review_creation_date",
            "review_answer_timestamp",
        ],
        "pk": ["review_id", "order_id"],
    },
]


def compute_processed_import_hash(processed_dir: Path) -> str:
    """Compute a deterministic SHA-256 fingerprint across all 9 processed CSVs."""
    digest = hashlib.sha256()
    for spec in TABLE_LOAD_ORDER:
        csv_path = processed_dir / spec["csv"]
        if not csv_path.exists():
            raise FileNotFoundError(f"Processed CSV missing: {csv_path}")
        digest.update(spec["csv"].encode("utf-8"))
        with open(csv_path, "rb") as fh:
            for chunk in iter(lambda: fh.read(1024 * 1024), b""):
                digest.update(chunk)
    return digest.hexdigest()


def _copy_csv_to_temp_and_upsert(
    raw_pg_conn: Any,
    table_name: str,
    columns: list[str],
    pk_cols: list[str],
    csv_path: Path,
    import_batch_id: int | None = None,
) -> int:
    """Stage a CSV into a transaction-scoped TEMP table via COPY, then upsert idempotently."""
    stage_table = f"stg_{table_name}"
    col_list_sql = ", ".join(columns)
    pk_sql = ", ".join(pk_cols)

    with raw_pg_conn.cursor() as cur:
        cur.execute(
            f"CREATE TEMP TABLE {stage_table} (LIKE {table_name} INCLUDING DEFAULTS) ON COMMIT DROP"
        )
        copy_sql = (
            f"COPY {stage_table} ({col_list_sql}) "
            "FROM STDIN WITH (FORMAT csv, HEADER true, NULL '', ENCODING 'UTF8')"
        )
        with open(csv_path, "r", encoding="utf-8") as fh:
            cur.copy_expert(copy_sql, fh)

        if import_batch_id is not None:
            cur.execute(
                f"""
                INSERT INTO {table_name} ({col_list_sql}, import_batch_id)
                SELECT {col_list_sql}, %s FROM {stage_table}
                ON CONFLICT ({pk_sql}) DO NOTHING
                """,
                (import_batch_id,),
            )
        else:
            cur.execute(
                f"""
                INSERT INTO {table_name} ({col_list_sql})
                SELECT {col_list_sql} FROM {stage_table}
                ON CONFLICT ({pk_sql}) DO NOTHING
                """
            )
        return int(cur.rowcount if cur.rowcount is not None and cur.rowcount >= 0 else 0)


def verify_database_counts_and_fks(processed_dir: Path, sa_engine=engine) -> dict[str, Any]:
    """Reconcile PostgreSQL row counts with processed CSVs and verify 0 orphan FKs."""
    reconciliation: list[dict[str, Any]] = []
    all_counts_match = True

    with sa_engine.connect() as conn:
        for spec in TABLE_LOAD_ORDER:
            table_name = spec["table"]
            csv_path = processed_dir / spec["csv"]
            csv_rows = int(sum(1 for _ in pd.read_csv(csv_path, chunksize=50000, usecols=[0]) for _ in [0]))
            # Exact CSV count
            csv_rows = int(sum(len(chunk) for chunk in pd.read_csv(csv_path, chunksize=100000, usecols=[0])))
            db_rows = int(conn.execute(text(f"SELECT COUNT(*) FROM {table_name}")).scalar_one())
            matches = csv_rows == db_rows
            if not matches:
                all_counts_match = False
            reconciliation.append(
                {
                    "table": table_name,
                    "processed_csv": spec["csv"],
                    "processed_csv_rows": csv_rows,
                    "postgres_rows": db_rows,
                    "matches": matches,
                }
            )

        fk_queries = [
            ("products.product_category_name -> product_categories", "SELECT COUNT(*) FROM products p LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name WHERE p.product_category_name IS NOT NULL AND pc.product_category_name IS NULL"),
            ("orders.customer_id -> customers", "SELECT COUNT(*) FROM orders o LEFT JOIN customers c ON o.customer_id = c.customer_id WHERE c.customer_id IS NULL"),
            ("orders.import_batch_id -> data_import_history", "SELECT COUNT(*) FROM orders o LEFT JOIN data_import_history h ON o.import_batch_id = h.id WHERE o.import_batch_id IS NOT NULL AND h.id IS NULL"),
            ("order_items.order_id -> orders", "SELECT COUNT(*) FROM order_items oi LEFT JOIN orders o ON oi.order_id = o.order_id WHERE o.order_id IS NULL"),
            ("order_items.product_id -> products", "SELECT COUNT(*) FROM order_items oi LEFT JOIN products p ON oi.product_id = p.product_id WHERE p.product_id IS NULL"),
            ("order_items.seller_id -> sellers", "SELECT COUNT(*) FROM order_items oi LEFT JOIN sellers s ON oi.seller_id = s.seller_id WHERE s.seller_id IS NULL"),
            ("payments.order_id -> orders", "SELECT COUNT(*) FROM payments pay LEFT JOIN orders o ON pay.order_id = o.order_id WHERE o.order_id IS NULL"),
            ("reviews.order_id -> orders", "SELECT COUNT(*) FROM reviews r LEFT JOIN orders o ON r.order_id = o.order_id WHERE o.order_id IS NULL"),
        ]
        fk_checks: list[dict[str, Any]] = []
        total_orphans = 0
        for label, sql in fk_queries:
            orphan_count = int(conn.execute(text(sql)).scalar_one())
            total_orphans += orphan_count
            fk_checks.append({"relationship": label, "orphan_rows": orphan_count})

        import_history = [
            dict(row._mapping)
            for row in conn.execute(
                text(
                    "SELECT id, dataset_source, import_hash, imported_at, status, "
                    "total_raw_records, total_cleaned_records, records_removed "
                    "FROM data_import_history ORDER BY id"
                )
            )
        ]

    return {
        "all_counts_match": all_counts_match,
        "total_orphan_rows": total_orphans,
        "reconciliation": reconciliation,
        "foreign_key_verification": fk_checks,
        "import_history": [
            {**r, "imported_at": r["imported_at"].isoformat() if r["imported_at"] else None}
            for r in import_history
        ],
    }


def load_processed_data_to_postgres(
    processed_dir: Path,
    report_dir: Path,
    raw_dir: Path | None = None,
    dataset_source: str = "Olist Brazilian E-Commerce Public Dataset (Kaggle)",
    sa_engine=engine,
) -> dict[str, Any]:
    """Idempotently load all 9 processed CSVs into PostgreSQL inside a single transaction."""
    import_hash = compute_processed_import_hash(processed_dir)
    raw_hashes_before = compute_raw_files_sha256(raw_dir) if raw_dir else {}

    cleaning_report_path = report_dir / "cleaning_report.json"
    if cleaning_report_path.exists():
        cleaning_report = json.loads(cleaning_report_path.read_text(encoding="utf-8"))
        total_raw = int(cleaning_report["total_raw_records"])
        total_cleaned = int(cleaning_report["total_processed_records"])
    else:
        total_cleaned = sum(
            int(sum(len(c) for c in pd.read_csv(processed_dir / spec["csv"], chunksize=100000, usecols=[0])))
            for spec in TABLE_LOAD_ORDER
        )
        total_raw = total_cleaned
        cleaning_report = {"note": "cleaning_report.json not found; loaded directly from processed CSVs."}

    records_removed = max(0, total_raw - total_cleaned)

    # Check if this exact dataset fingerprint was already loaded successfully
    with sa_engine.connect() as conn:
        existing = conn.execute(
            text("SELECT id, status FROM data_import_history WHERE import_hash = :h"),
            {"h": import_hash},
        ).fetchone()
        if existing is not None and existing._mapping["status"] == "completed":
            verification = verify_database_counts_and_fks(processed_dir, sa_engine=sa_engine)
            raw_hashes_after = compute_raw_files_sha256(raw_dir) if raw_dir else {}
            return {
                "already_imported": True,
                "import_batch_id": int(existing._mapping["id"]),
                "import_hash": import_hash,
                "inserted_counts": {spec["table"]: 0 for spec in TABLE_LOAD_ORDER},
                "raw_files_unchanged": raw_hashes_before == raw_hashes_after,
                **verification,
            }

    inserted_counts: dict[str, int] = {}
    batch_id: int

    # Execute the entire load inside a single DBAPI transaction (auto-rollback on any error)
    raw_conn = sa_engine.raw_connection()
    try:
        raw_conn.autocommit = False
        with raw_conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO data_import_history (
                    dataset_source, import_hash, imported_at, status,
                    total_raw_records, total_cleaned_records, records_removed, quality_report_json
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb)
                ON CONFLICT (import_hash) DO UPDATE SET
                    imported_at = EXCLUDED.imported_at,
                    status = 'in_progress'
                RETURNING id
                """,
                (
                    dataset_source,
                    import_hash,
                    datetime.now(timezone.utc),
                    "in_progress",
                    total_raw,
                    total_cleaned,
                    records_removed,
                    json.dumps(cleaning_report),
                ),
            )
            batch_id = int(cur.fetchone()[0])

        for spec in TABLE_LOAD_ORDER:
            csv_path = processed_dir / spec["csv"]
            inserted = _copy_csv_to_temp_and_upsert(
                raw_pg_conn=raw_conn,
                table_name=spec["table"],
                columns=spec["columns"],
                pk_cols=spec["pk"],
                csv_path=csv_path,
                import_batch_id=batch_id if spec.get("attach_import_batch_id") else None,
            )
            inserted_counts[spec["table"]] = inserted

        with raw_conn.cursor() as cur:
            cur.execute(
                "UPDATE data_import_history SET status = 'completed' WHERE id = %s",
                (batch_id,),
            )
            cur.execute(
                """
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM pg_matviews WHERE matviewname = 'mv_order_fact_summary'
                    ) THEN
                        REFRESH MATERIALIZED VIEW mv_order_fact_summary;
                    END IF;
                END $$;
                """
            )

        raw_conn.commit()
        try:
            from app.core.cache import analytics_cache
            analytics_cache.clear()
        except Exception:
            pass
    except Exception:
        raw_conn.rollback()
        raise
    finally:
        raw_conn.close()

    verification = verify_database_counts_and_fks(processed_dir, sa_engine=sa_engine)
    raw_hashes_after = compute_raw_files_sha256(raw_dir) if raw_dir else {}

    result = {
        "already_imported": False,
        "import_batch_id": batch_id,
        "import_hash": import_hash,
        "inserted_counts": inserted_counts,
        "raw_files_unchanged": raw_hashes_before == raw_hashes_after,
        **verification,
    }
    (report_dir / "db_load_verification.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    return result


if __name__ == "__main__":
    settings = get_settings()
    summary = load_processed_data_to_postgres(
        processed_dir=settings.processed_data_dir,
        report_dir=settings.reports_dir,
        raw_dir=settings.raw_data_dir,
    )
    print(
        f"DB Load Complete | batch_id={summary['import_batch_id']} | "
        f"already_imported={summary['already_imported']} | "
        f"all_counts_match={summary['all_counts_match']} | "
        f"total_orphans={summary['total_orphan_rows']} | "
        f"raw_unchanged={summary['raw_files_unchanged']}"
    )
