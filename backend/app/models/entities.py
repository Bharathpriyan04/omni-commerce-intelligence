"""Normalized PostgreSQL ORM schema for the Omni-Commerce Intelligence Platform."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ProductCategory(Base):
    __tablename__ = "product_categories"

    product_category_name: Mapped[str] = mapped_column(String(120), primary_key=True)
    product_category_name_english: Mapped[str] = mapped_column(String(120), nullable=False)

    products: Mapped[list["Product"]] = relationship(back_populates="category")


class Geolocation(Base):
    __tablename__ = "geolocation"

    geolocation_zip_code_prefix: Mapped[str] = mapped_column(String(10), primary_key=True)
    geolocation_lat: Mapped[float] = mapped_column(Float, nullable=False)
    geolocation_lng: Mapped[float] = mapped_column(Float, nullable=False)
    geolocation_city: Mapped[str] = mapped_column(String(120), nullable=False)
    geolocation_state: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    sample_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class Customer(Base):
    __tablename__ = "customers"

    customer_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    customer_unique_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    customer_zip_code_prefix: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    customer_city: Mapped[str] = mapped_column(String(120), nullable=False)
    customer_state: Mapped[str] = mapped_column(String(8), nullable=False, index=True)

    orders: Mapped[list["Order"]] = relationship(back_populates="customer")


class Seller(Base):
    __tablename__ = "sellers"

    seller_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    seller_zip_code_prefix: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    seller_city: Mapped[str] = mapped_column(String(120), nullable=False)
    seller_state: Mapped[str] = mapped_column(String(8), nullable=False, index=True)

    order_items: Mapped[list["OrderItem"]] = relationship(back_populates="seller")


class Product(Base):
    __tablename__ = "products"

    product_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    product_category_name: Mapped[str | None] = mapped_column(
        String(120),
        ForeignKey("product_categories.product_category_name", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    product_name_length: Mapped[int | None] = mapped_column(Integer, nullable=True)
    product_description_length: Mapped[int | None] = mapped_column(Integer, nullable=True)
    product_photos_qty: Mapped[int | None] = mapped_column(Integer, nullable=True)
    product_weight_g: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    product_length_cm: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    product_height_cm: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    product_width_cm: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)

    category: Mapped[ProductCategory | None] = relationship(back_populates="products")
    order_items: Mapped[list["OrderItem"]] = relationship(back_populates="product")


class DataImportHistory(Base):
    __tablename__ = "data_import_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dataset_source: Mapped[str] = mapped_column(String(255), nullable=False)
    import_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    status: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    total_raw_records: Mapped[int] = mapped_column(Integer, nullable=False)
    total_cleaned_records: Mapped[int] = mapped_column(Integer, nullable=False)
    records_removed: Mapped[int] = mapped_column(Integer, nullable=False)
    quality_report_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)

    orders: Mapped[list["Order"]] = relationship(back_populates="import_batch")


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        Index("ix_orders_status_purchase_ts", "order_status", "order_purchase_timestamp"),
    )

    order_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    customer_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("customers.customer_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    order_status: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    order_purchase_timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    order_approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    order_delivered_carrier_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    order_delivered_customer_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    order_estimated_delivery_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    import_batch_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("data_import_history.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    customer: Mapped[Customer] = relationship(back_populates="orders")
    import_batch: Mapped[DataImportHistory | None] = relationship(back_populates="orders")
    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")
    payments: Mapped[list["Payment"]] = relationship(back_populates="order", cascade="all, delete-orphan")
    reviews: Mapped[list["Review"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"

    order_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("orders.order_id", ondelete="CASCADE"),
        primary_key=True,
    )
    order_item_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("products.product_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    seller_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("sellers.seller_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    shipping_limit_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    freight_value: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    order: Mapped[Order] = relationship(back_populates="items")
    product: Mapped[Product] = relationship(back_populates="order_items")
    seller: Mapped[Seller] = relationship(back_populates="order_items")


class Payment(Base):
    __tablename__ = "payments"

    order_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("orders.order_id", ondelete="CASCADE"),
        primary_key=True,
    )
    payment_sequential: Mapped[int] = mapped_column(Integer, primary_key=True)
    payment_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    payment_installments: Mapped[int] = mapped_column(Integer, nullable=False)
    payment_value: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    order: Mapped[Order] = relationship(back_populates="payments")


class Review(Base):
    __tablename__ = "reviews"

    review_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    order_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("orders.order_id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    review_score: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    review_comment_title: Mapped[str | None] = mapped_column(Text, nullable=True)
    review_comment_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    review_creation_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    review_answer_timestamp: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    order: Mapped[Order] = relationship(back_populates="reviews")


class ModelMetric(Base):
    __tablename__ = "model_metrics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    model_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    model_type: Mapped[str] = mapped_column(String(100), nullable=False)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False)
    dataset_cutoff: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    artifact_path: Mapped[str] = mapped_column(String(255), nullable=False)
    metrics_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    parameters_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)

    predictions: Mapped[list["PredictionResult"]] = relationship(
        back_populates="model_metric", cascade="all, delete-orphan"
    )


class PredictionResult(Base):
    __tablename__ = "prediction_results"
    __table_args__ = (
        Index("ix_prediction_type_entity", "prediction_type", "entity_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    model_metric_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("model_metrics.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    prediction_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    predicted_label: Mapped[str | None] = mapped_column(String(64), nullable=True)
    predicted_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    lower_bound: Mapped[float | None] = mapped_column(Float, nullable=True)
    upper_bound: Mapped[float | None] = mapped_column(Float, nullable=True)
    details_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow, index=True)

    model_metric: Mapped[ModelMetric] = relationship(back_populates="predictions")


class MarketingLead(Base):
    """Olist Marketing Funnel dataset: marketing qualified leads (MQLs)."""

    __tablename__ = "marketing_leads"

    mql_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    first_contact_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    landing_page_id: Mapped[str] = mapped_column(String(64), nullable=False)
    # Nullable on purpose: the source file has blank origins; they are reported as "not recorded".
    origin: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)

    deal: Mapped["ClosedDeal | None"] = relationship(back_populates="lead", uselist=False)


class ClosedDeal(Base):
    """Olist Marketing Funnel dataset: leads that became sellers.

    ``seller_id`` is intentionally NOT a foreign key: most closed-deal sellers have not (yet) sold on
    the marketplace in the orders dataset, so they do not exist in ``sellers``.
    """

    __tablename__ = "closed_deals"

    mql_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("marketing_leads.mql_id", ondelete="CASCADE"), primary_key=True
    )
    seller_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    sdr_id: Mapped[str] = mapped_column(String(64), nullable=False)
    sr_id: Mapped[str] = mapped_column(String(64), nullable=False)
    won_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    business_segment: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    lead_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    lead_behaviour_profile: Mapped[str | None] = mapped_column(String(64), nullable=True)
    has_company: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    has_gtin: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    average_stock: Mapped[str | None] = mapped_column(String(32), nullable=True)
    business_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    declared_product_catalog_size: Mapped[float | None] = mapped_column(Float, nullable=True)
    declared_monthly_revenue: Mapped[Decimal | None] = mapped_column(Numeric(16, 2), nullable=True)

    lead: Mapped[MarketingLead] = relationship(back_populates="deal")
