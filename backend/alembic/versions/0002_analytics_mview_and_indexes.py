"""Add PostgreSQL analytics materialized view and covering indexes.

Revision ID: 0002_analytics_mview
Revises: 0001_initial_schema
Create Date: 2026-12-07

"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "0002_analytics_mview"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index("ix_order_items_order_product", "order_items", ["order_id", "product_id"], unique=False)
    op.create_index("ix_products_cat_prod", "products", ["product_category_name", "product_id"], unique=False)

    op.execute(
        """
        CREATE MATERIALIZED VIEW IF NOT EXISTS mv_order_fact_summary AS
        WITH order_pay AS (
            SELECT order_id, COALESCE(SUM(payment_value), 0.0)::float AS payment_total
            FROM payments
            GROUP BY order_id
        ),
        order_rev AS (
            SELECT order_id,
                   AVG(review_score)::float AS avg_review_score,
                   COUNT(*)::int AS review_count
            FROM reviews
            GROUP BY order_id
        )
        SELECT
            o.order_id,
            o.customer_id,
            c.customer_unique_id,
            c.customer_city,
            c.customer_state,
            o.order_status,
            o.order_purchase_timestamp,
            o.order_delivered_customer_date,
            o.order_estimated_delivery_date,
            op.payment_total::float AS payment_total,
            orv.avg_review_score,
            COALESCE(orv.review_count, 0)::int AS review_count,
            CASE
                WHEN o.order_delivered_customer_date IS NOT NULL
                THEN EXTRACT(EPOCH FROM (o.order_delivered_customer_date - o.order_purchase_timestamp)) / 86400.0
                ELSE NULL
            END::float AS delivery_days,
            CASE
                WHEN o.order_delivered_customer_date IS NOT NULL
                THEN EXTRACT(EPOCH FROM (o.order_estimated_delivery_date - o.order_purchase_timestamp)) / 86400.0
                ELSE NULL
            END::float AS estimated_days,
            CASE
                WHEN o.order_delivered_customer_date IS NOT NULL
                THEN EXTRACT(EPOCH FROM (o.order_delivered_customer_date - o.order_estimated_delivery_date)) / 86400.0
                ELSE NULL
            END::float AS delay_days
        FROM orders o
        JOIN customers c ON o.customer_id = c.customer_id
        LEFT JOIN order_pay op ON o.order_id = op.order_id
        LEFT JOIN order_rev orv ON o.order_id = orv.order_id
        """
    )

    op.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_mv_order_fact_order_id ON mv_order_fact_summary (order_id)")
    op.execute("CREATE INDEX IF NOT EXISTS ix_mv_order_fact_status_ts ON mv_order_fact_summary (order_status, order_purchase_timestamp)")
    op.execute("CREATE INDEX IF NOT EXISTS ix_mv_order_fact_state ON mv_order_fact_summary (customer_state)")
    op.execute("CREATE INDEX IF NOT EXISTS ix_mv_order_fact_cust_uid ON mv_order_fact_summary (customer_unique_id)")


def downgrade() -> None:
    op.execute("DROP MATERIALIZED VIEW IF EXISTS mv_order_fact_summary")
    op.drop_index("ix_products_cat_prod", table_name="products")
    op.drop_index("ix_order_items_order_product", table_name="order_items")
