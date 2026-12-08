"""Phase 4 tests for PostgreSQL loading, row reconciliation, idempotency, and rollback."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.database import engine  # noqa: E402
from app.services.db_loader import (  # noqa: E402
    _copy_csv_to_temp_and_upsert,
    load_processed_data_to_postgres,
    verify_database_counts_and_fks,
)


class DbLoaderTests(unittest.TestCase):
    def test_postgres_row_counts_reconcile_and_zero_orphans(self) -> None:
        settings = get_settings()
        verification = verify_database_counts_and_fks(settings.processed_data_dir, sa_engine=engine)
        self.assertTrue(verification["all_counts_match"])
        self.assertEqual(verification["total_orphan_rows"], 0)
        self.assertGreaterEqual(len(verification["import_history"]), 1)
        self.assertEqual(verification["import_history"][0]["status"], "completed")

    def test_repeated_import_is_idempotent_without_duplication(self) -> None:
        settings = get_settings()
        second_run = load_processed_data_to_postgres(
            processed_dir=settings.processed_data_dir,
            report_dir=settings.reports_dir,
            raw_dir=settings.raw_data_dir,
            sa_engine=engine,
        )
        self.assertTrue(second_run["already_imported"])
        self.assertTrue(second_run["all_counts_match"])
        self.assertEqual(second_run["total_orphan_rows"], 0)
        self.assertTrue(second_run["raw_files_unchanged"])
        for tbl, inserted in second_run["inserted_counts"].items():
            self.assertEqual(inserted, 0, msg=f"Unexpected re-insert in {tbl}")

    def test_staging_upsert_on_conflict_do_nothing_creates_no_duplicates(self) -> None:
        settings = get_settings()
        raw_conn = engine.raw_connection()
        try:
            raw_conn.autocommit = False
            inserted = _copy_csv_to_temp_and_upsert(
                raw_pg_conn=raw_conn,
                table_name="product_categories",
                columns=["product_category_name", "product_category_name_english"],
                pk_cols=["product_category_name"],
                csv_path=settings.processed_data_dir / "product_categories.csv",
            )
            self.assertEqual(inserted, 0)
            raw_conn.rollback()
        finally:
            raw_conn.close()

    def test_transaction_rollback_on_failure_leaves_db_clean(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bad_processed = Path(tmp) / "processed"
            bad_processed.mkdir(parents=True, exist_ok=True)
            settings = get_settings()
            # Copy valid product_categories.csv, but write an invalid orders.csv referencing missing customer
            (bad_processed / "product_categories.csv").write_text(
                "product_category_name,product_category_name_english\ntest_rollback_cat,test_rollback_cat_en\n",
                encoding="utf-8",
            )
            for fname in [
                "geolocation.csv",
                "customers.csv",
                "sellers.csv",
                "products.csv",
                "order_items.csv",
                "payments.csv",
                "reviews.csv",
            ]:
                # Minimal header-only valid CSVs
                header = (settings.processed_data_dir / fname).read_text(encoding="utf-8").splitlines()[0]
                (bad_processed / fname).write_text(header + "\n", encoding="utf-8")

            # orders.csv with non-existent customer_id will trigger FK violation mid-transaction
            (bad_processed / "orders.csv").write_text(
                "order_id,customer_id,order_status,order_purchase_timestamp,order_approved_at,order_delivered_carrier_date,order_delivered_customer_date,order_estimated_delivery_date\n"
                "bad_order_1,nonexistent_cust,delivered,2018-01-01T00:00:00Z,,,,2018-01-10T00:00:00Z\n",
                encoding="utf-8",
            )

            with engine.connect() as conn:
                before_cat_count = conn.execute(
                    text("SELECT COUNT(*) FROM product_categories WHERE product_category_name = 'test_rollback_cat'")
                ).scalar_one()
                before_hist_count = conn.execute(text("SELECT COUNT(*) FROM data_import_history")).scalar_one()
            self.assertEqual(before_cat_count, 0)

            with self.assertRaises(Exception):
                load_processed_data_to_postgres(
                    processed_dir=bad_processed,
                    report_dir=Path(tmp),
                    sa_engine=engine,
                )

            # Confirm product_categories and data_import_history were both rolled back cleanly
            with engine.connect() as conn:
                after_cat_count = conn.execute(
                    text("SELECT COUNT(*) FROM product_categories WHERE product_category_name = 'test_rollback_cat'")
                ).scalar_one()
                after_hist_count = conn.execute(text("SELECT COUNT(*) FROM data_import_history")).scalar_one()
            self.assertEqual(after_cat_count, 0)
            self.assertEqual(after_hist_count, before_hist_count)


if __name__ == "__main__":
    unittest.main()
