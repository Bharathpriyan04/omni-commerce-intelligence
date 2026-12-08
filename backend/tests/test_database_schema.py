"""Phase 2 verification tests for the live PostgreSQL schema and Alembic state."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import SessionLocal, check_database_connection, engine  # noqa: E402
from app.models import (  # noqa: E402
    Customer,
    Order,
    Product,
    ProductCategory,
)


EXPECTED_TABLES: dict[str, list[str]] = {
    "product_categories": ["product_category_name"],
    "geolocation": ["geolocation_zip_code_prefix"],
    "customers": ["customer_id"],
    "sellers": ["seller_id"],
    "products": ["product_id"],
    "data_import_history": ["id"],
    "orders": ["order_id"],
    "order_items": ["order_id", "order_item_id"],
    "payments": ["order_id", "payment_sequential"],
    "reviews": ["review_id", "order_id"],
    "model_metrics": ["id"],
    "prediction_results": ["id"],
}


class DatabaseSchemaTests(unittest.TestCase):
    def test_postgresql_connection_and_alembic_head(self) -> None:
        ok, msg = check_database_connection()
        self.assertTrue(ok, msg=msg)

        alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
        alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
        script = ScriptDirectory.from_config(alembic_cfg)
        head_rev = script.get_current_head()

        with engine.connect() as conn:
            context = MigrationContext.configure(conn)
            current_rev = context.get_current_revision()
        self.assertEqual(current_rev, head_rev)

    def test_all_12_tables_pks_fks_and_indexes_exist(self) -> None:
        inspector = inspect(engine)
        existing_tables = set(inspector.get_table_names())
        for table_name, expected_pk in EXPECTED_TABLES.items():
            self.assertIn(table_name, existing_tables)
            pk = inspector.get_pk_constraint(table_name)
            self.assertEqual(pk["constrained_columns"], expected_pk, msg=table_name)

        # Verify key foreign keys
        orders_fks = {(tuple(fk["constrained_columns"]), fk["referred_table"]) for fk in inspector.get_foreign_keys("orders")}
        self.assertIn((("customer_id",), "customers"), orders_fks)
        self.assertIn((("import_batch_id",), "data_import_history"), orders_fks)

        items_fks = {(tuple(fk["constrained_columns"]), fk["referred_table"]) for fk in inspector.get_foreign_keys("order_items")}
        self.assertIn((("order_id",), "orders"), items_fks)
        self.assertIn((("product_id",), "products"), items_fks)
        self.assertIn((("seller_id",), "sellers"), items_fks)

        payments_fks = {(tuple(fk["constrained_columns"]), fk["referred_table"]) for fk in inspector.get_foreign_keys("payments")}
        self.assertIn((("order_id",), "orders"), payments_fks)

        reviews_fks = {(tuple(fk["constrained_columns"]), fk["referred_table"]) for fk in inspector.get_foreign_keys("reviews")}
        self.assertIn((("order_id",), "orders"), reviews_fks)

        products_fks = {(tuple(fk["constrained_columns"]), fk["referred_table"]) for fk in inspector.get_foreign_keys("products")}
        self.assertIn((("product_category_name",), "product_categories"), products_fks)

        pred_fks = {(tuple(fk["constrained_columns"]), fk["referred_table"]) for fk in inspector.get_foreign_keys("prediction_results")}
        self.assertIn((("model_metric_id",), "model_metrics"), pred_fks)

        # Verify indexes exist on frequently queried tables
        orders_idx_names = {idx["name"] for idx in inspector.get_indexes("orders")}
        self.assertIn("ix_orders_status_purchase_ts", orders_idx_names)
        self.assertIn("ix_orders_customer_id", orders_idx_names)

        customers_idx_names = {idx["name"] for idx in inspector.get_indexes("customers")}
        self.assertIn("ix_customers_customer_unique_id", customers_idx_names)
        self.assertIn("ix_customers_customer_state", customers_idx_names)

    def test_foreign_key_constraint_enforced_and_rolled_back(self) -> None:
        session = SessionLocal()
        try:
            # Attempting to insert an order with a non-existent customer_id must raise IntegrityError
            bad_order = Order(
                order_id="test_nonexistent_order",
                customer_id="nonexistent_customer_id",
                order_status="delivered",
                order_purchase_timestamp="2020-01-01T00:00:00Z",
                order_estimated_delivery_date="2020-01-10T00:00:00Z",
            )
            session.add(bad_order)
            with self.assertRaises(IntegrityError):
                session.flush()
        finally:
            session.rollback()
            session.close()

    def test_orm_relationships_work_inside_rolled_back_transaction(self) -> None:
        conn = engine.connect()
        trans = conn.begin()
        session = SessionLocal(bind=conn)
        try:
            cat = ProductCategory(
                product_category_name="test_cat_pt",
                product_category_name_english="test_cat_en",
            )
            prod = Product(product_id="test_prod_1", category=cat)
            cust = Customer(
                customer_id="test_cust_1",
                customer_unique_id="test_uniq_1",
                customer_zip_code_prefix="01001",
                customer_city="sao paulo",
                customer_state="SP",
            )
            session.add_all([cat, prod, cust])
            session.flush()
            fetched_prod = session.get(Product, "test_prod_1")
            self.assertIsNotNone(fetched_prod)
            self.assertEqual(fetched_prod.category.product_category_name_english, "test_cat_en")
            row_count = session.execute(text("SELECT COUNT(*) FROM customers WHERE customer_id = 'test_cust_1'")).scalar()
            self.assertEqual(row_count, 1)
        finally:
            session.close()
            trans.rollback()
            conn.close()


if __name__ == "__main__":
    unittest.main()
