"""Initial normalized schema for Omni-Commerce Intelligence.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-07

"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "product_categories",
        sa.Column("product_category_name", sa.String(length=120), nullable=False),
        sa.Column("product_category_name_english", sa.String(length=120), nullable=False),
        sa.PrimaryKeyConstraint("product_category_name"),
    )

    op.create_table(
        "geolocation",
        sa.Column("geolocation_zip_code_prefix", sa.String(length=10), nullable=False),
        sa.Column("geolocation_lat", sa.Float(), nullable=False),
        sa.Column("geolocation_lng", sa.Float(), nullable=False),
        sa.Column("geolocation_city", sa.String(length=120), nullable=False),
        sa.Column("geolocation_state", sa.String(length=8), nullable=False),
        sa.Column("sample_count", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("geolocation_zip_code_prefix"),
    )
    op.create_index("ix_geolocation_geolocation_state", "geolocation", ["geolocation_state"], unique=False)

    op.create_table(
        "customers",
        sa.Column("customer_id", sa.String(length=64), nullable=False),
        sa.Column("customer_unique_id", sa.String(length=64), nullable=False),
        sa.Column("customer_zip_code_prefix", sa.String(length=10), nullable=False),
        sa.Column("customer_city", sa.String(length=120), nullable=False),
        sa.Column("customer_state", sa.String(length=8), nullable=False),
        sa.PrimaryKeyConstraint("customer_id"),
    )
    op.create_index("ix_customers_customer_unique_id", "customers", ["customer_unique_id"], unique=False)
    op.create_index("ix_customers_customer_zip_code_prefix", "customers", ["customer_zip_code_prefix"], unique=False)
    op.create_index("ix_customers_customer_state", "customers", ["customer_state"], unique=False)

    op.create_table(
        "sellers",
        sa.Column("seller_id", sa.String(length=64), nullable=False),
        sa.Column("seller_zip_code_prefix", sa.String(length=10), nullable=False),
        sa.Column("seller_city", sa.String(length=120), nullable=False),
        sa.Column("seller_state", sa.String(length=8), nullable=False),
        sa.PrimaryKeyConstraint("seller_id"),
    )
    op.create_index("ix_sellers_seller_zip_code_prefix", "sellers", ["seller_zip_code_prefix"], unique=False)
    op.create_index("ix_sellers_seller_state", "sellers", ["seller_state"], unique=False)

    op.create_table(
        "products",
        sa.Column("product_id", sa.String(length=64), nullable=False),
        sa.Column("product_category_name", sa.String(length=120), nullable=True),
        sa.Column("product_name_length", sa.Integer(), nullable=True),
        sa.Column("product_description_length", sa.Integer(), nullable=True),
        sa.Column("product_photos_qty", sa.Integer(), nullable=True),
        sa.Column("product_weight_g", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column("product_length_cm", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column("product_height_cm", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column("product_width_cm", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.ForeignKeyConstraint(
            ["product_category_name"],
            ["product_categories.product_category_name"],
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("product_id"),
    )
    op.create_index("ix_products_product_category_name", "products", ["product_category_name"], unique=False)

    op.create_table(
        "data_import_history",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("dataset_source", sa.String(length=255), nullable=False),
        sa.Column("import_hash", sa.String(length=64), nullable=False),
        sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("total_raw_records", sa.Integer(), nullable=False),
        sa.Column("total_cleaned_records", sa.Integer(), nullable=False),
        sa.Column("records_removed", sa.Integer(), nullable=False),
        sa.Column("quality_report_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("import_hash"),
    )
    op.create_index("ix_data_import_history_status", "data_import_history", ["status"], unique=False)

    op.create_table(
        "orders",
        sa.Column("order_id", sa.String(length=64), nullable=False),
        sa.Column("customer_id", sa.String(length=64), nullable=False),
        sa.Column("order_status", sa.String(length=32), nullable=False),
        sa.Column("order_purchase_timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("order_approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("order_delivered_carrier_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("order_delivered_customer_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("order_estimated_delivery_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("import_batch_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.customer_id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["import_batch_id"], ["data_import_history.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("order_id"),
    )
    op.create_index("ix_orders_customer_id", "orders", ["customer_id"], unique=False)
    op.create_index("ix_orders_order_status", "orders", ["order_status"], unique=False)
    op.create_index("ix_orders_order_purchase_timestamp", "orders", ["order_purchase_timestamp"], unique=False)
    op.create_index(
        "ix_orders_order_delivered_customer_date", "orders", ["order_delivered_customer_date"], unique=False
    )
    op.create_index("ix_orders_import_batch_id", "orders", ["import_batch_id"], unique=False)
    op.create_index(
        "ix_orders_status_purchase_ts", "orders", ["order_status", "order_purchase_timestamp"], unique=False
    )

    op.create_table(
        "order_items",
        sa.Column("order_id", sa.String(length=64), nullable=False),
        sa.Column("order_item_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.String(length=64), nullable=False),
        sa.Column("seller_id", sa.String(length=64), nullable=False),
        sa.Column("shipping_limit_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("price", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("freight_value", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.ForeignKeyConstraint(["order_id"], ["orders.order_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["product_id"], ["products.product_id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["seller_id"], ["sellers.seller_id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("order_id", "order_item_id"),
    )
    op.create_index("ix_order_items_product_id", "order_items", ["product_id"], unique=False)
    op.create_index("ix_order_items_seller_id", "order_items", ["seller_id"], unique=False)

    op.create_table(
        "payments",
        sa.Column("order_id", sa.String(length=64), nullable=False),
        sa.Column("payment_sequential", sa.Integer(), nullable=False),
        sa.Column("payment_type", sa.String(length=32), nullable=False),
        sa.Column("payment_installments", sa.Integer(), nullable=False),
        sa.Column("payment_value", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.ForeignKeyConstraint(["order_id"], ["orders.order_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("order_id", "payment_sequential"),
    )
    op.create_index("ix_payments_payment_type", "payments", ["payment_type"], unique=False)

    op.create_table(
        "reviews",
        sa.Column("review_id", sa.String(length=64), nullable=False),
        sa.Column("order_id", sa.String(length=64), nullable=False),
        sa.Column("review_score", sa.Integer(), nullable=False),
        sa.Column("review_comment_title", sa.Text(), nullable=True),
        sa.Column("review_comment_message", sa.Text(), nullable=True),
        sa.Column("review_creation_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("review_answer_timestamp", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["order_id"], ["orders.order_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("review_id", "order_id"),
    )
    op.create_index("ix_reviews_order_id", "reviews", ["order_id"], unique=False)
    op.create_index("ix_reviews_review_score", "reviews", ["review_score"], unique=False)
    op.create_index("ix_reviews_review_creation_date", "reviews", ["review_creation_date"], unique=False)

    op.create_table(
        "model_metrics",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("model_name", sa.String(length=100), nullable=False),
        sa.Column("model_type", sa.String(length=100), nullable=False),
        sa.Column("model_version", sa.String(length=64), nullable=False),
        sa.Column("dataset_cutoff", sa.DateTime(timezone=True), nullable=True),
        sa.Column("trained_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("artifact_path", sa.String(length=255), nullable=False),
        sa.Column("metrics_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("parameters_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_model_metrics_model_name", "model_metrics", ["model_name"], unique=False)
    op.create_index("ix_model_metrics_trained_at", "model_metrics", ["trained_at"], unique=False)
    op.create_index("ix_model_metrics_is_active", "model_metrics", ["is_active"], unique=False)

    op.create_table(
        "prediction_results",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("model_metric_id", sa.Integer(), nullable=False),
        sa.Column("prediction_type", sa.String(length=64), nullable=False),
        sa.Column("entity_id", sa.String(length=64), nullable=False),
        sa.Column("predicted_label", sa.String(length=64), nullable=True),
        sa.Column("predicted_score", sa.Float(), nullable=True),
        sa.Column("lower_bound", sa.Float(), nullable=True),
        sa.Column("upper_bound", sa.Float(), nullable=True),
        sa.Column("details_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["model_metric_id"], ["model_metrics.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_prediction_results_model_metric_id", "prediction_results", ["model_metric_id"], unique=False
    )
    op.create_index(
        "ix_prediction_results_prediction_type", "prediction_results", ["prediction_type"], unique=False
    )
    op.create_index("ix_prediction_results_entity_id", "prediction_results", ["entity_id"], unique=False)
    op.create_index("ix_prediction_results_created_at", "prediction_results", ["created_at"], unique=False)
    op.create_index(
        "ix_prediction_type_entity", "prediction_results", ["prediction_type", "entity_id"], unique=False
    )


def downgrade() -> None:
    op.drop_table("prediction_results")
    op.drop_table("model_metrics")
    op.drop_table("reviews")
    op.drop_table("payments")
    op.drop_table("order_items")
    op.drop_table("orders")
    op.drop_table("data_import_history")
    op.drop_table("products")
    op.drop_table("sellers")
    op.drop_table("customers")
    op.drop_table("geolocation")
    op.drop_table("product_categories")
