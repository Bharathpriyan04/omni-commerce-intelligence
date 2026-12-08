"""Pydantic response schemas for all analytics & dashboard endpoints."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import PaginationMeta


class AppliedFiltersEcho(BaseModel):
    start_date: str | None = None
    end_date: str | None = None
    category: str | None = None
    state: str | None = None
    order_status: str | None = None
    effective_revenue_status: str
    revenue_note: str


class DeliveryPerformanceSummary(BaseModel):
    evaluated_orders: int
    avg_delivery_days: float | None
    median_delivery_days: float | None
    avg_estimated_days: float | None
    late_orders_count: int
    late_delivery_pct: float | None


class DashboardSummaryResponse(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "filters": {
                    "start_date": None,
                    "end_date": None,
                    "category": None,
                    "state": None,
                    "order_status": None,
                    "effective_revenue_status": "delivered",
                    "revenue_note": "Recognized revenue includes completed ('delivered') orders only.",
                },
                "total_revenue": 15422461.77,
                "total_orders": 96478,
                "total_all_status_orders": 99441,
                "total_customers": 93358,
                "average_order_value": 159.86,
                "average_review_score": 4.09,
                "delivery_performance": {
                    "evaluated_orders": 96470,
                    "avg_delivery_days": 12.56,
                    "median_delivery_days": 10.22,
                    "avg_estimated_days": 23.74,
                    "late_orders_count": 7826,
                    "late_delivery_pct": 8.11,
                },
                "available_categories": ["health_beauty", "watches_gifts"],
                "available_states": ["SP", "RJ", "MG"],
            }
        }
    )

    filters: AppliedFiltersEcho
    total_revenue: float
    total_orders: int
    total_all_status_orders: int
    total_customers: int
    average_order_value: float
    average_review_score: float | None
    delivery_performance: DeliveryPerformanceSummary
    available_categories: list[str]
    available_states: list[str]


class MonthlySalesPoint(BaseModel):
    year_month: str
    year: int
    orders_count: int
    revenue: float
    avg_order_value: float


class DailySalesPoint(BaseModel):
    date: str
    orders_count: int
    revenue: float


class CategoryRevenuePoint(BaseModel):
    category: str
    items_sold: int
    orders_count: int
    revenue: float
    avg_price: float


class StateRevenuePoint(BaseModel):
    state: str
    orders_count: int
    unique_customers: int
    revenue: float
    avg_order_value: float


class PaymentMethodPoint(BaseModel):
    payment_type: str
    transactions: int
    orders_count: int
    total_value: float
    avg_installments: float


class OrderStatusPoint(BaseModel):
    order_status: str
    orders_count: int
    payment_total: float


class SalesOverviewResponse(BaseModel):
    filters: AppliedFiltersEcho
    total_revenue: float
    total_orders: int
    average_order_value: float
    monthly_sales: list[MonthlySalesPoint]
    daily_sales: list[DailySalesPoint]
    category_revenue: list[CategoryRevenuePoint]
    state_revenue: list[StateRevenuePoint]
    payment_methods: list[PaymentMethodPoint]
    order_status_distribution: list[OrderStatusPoint]


class FrequencyBucketPoint(BaseModel):
    orders_placed: int
    customers_count: int


class CustomerSummaryRow(BaseModel):
    customer_unique_id: str
    customer_city: str
    customer_state: str
    orders_count: int
    total_spend: float
    avg_order_value: float
    first_purchase_at: str
    last_purchase_at: str


class CustomersOverviewResponse(BaseModel):
    filters: AppliedFiltersEcho
    total_customers: int
    repeat_customers: int
    one_time_customers: int
    repeat_customer_pct: float
    avg_purchase_frequency: float
    avg_customer_spend: float
    median_customer_spend: float
    purchase_frequency_distribution: list[FrequencyBucketPoint]
    state_distribution: list[StateRevenuePoint]
    pagination: PaginationMeta
    customers: list[CustomerSummaryRow]


class ProductPerformanceRow(BaseModel):
    product_id: str
    category: str
    units_sold: int
    orders_count: int
    total_revenue: float
    avg_price: float
    avg_review_score: float | None


class ProductsOverviewResponse(BaseModel):
    filters: AppliedFiltersEcho
    total_distinct_products: int
    total_units_sold: int
    total_product_revenue: float
    category_performance: list[CategoryRevenuePoint]
    pagination: PaginationMeta
    products: list[ProductPerformanceRow]


class StateDeliveryRow(BaseModel):
    state: str
    orders_count: int
    avg_delivery_days: float | None
    avg_estimated_days: float | None
    late_delivery_pct: float | None


class DelayDistributionPoint(BaseModel):
    delay_bucket: str
    orders_count: int


class DeliveryOverviewResponse(BaseModel):
    filters: AppliedFiltersEcho
    summary: DeliveryPerformanceSummary
    estimated_vs_actual_avg_diff_days: float | None = Field(
        description="Negative means delivered earlier than estimated on average."
    )
    state_performance: list[StateDeliveryRow]
    delay_distribution: list[DelayDistributionPoint]
    order_status_distribution: list[OrderStatusPoint]


class ReviewScoreCount(BaseModel):
    review_score: int
    review_count: int
    share_pct: float


class DelayVsReviewPoint(BaseModel):
    delivery_bucket: str
    orders_count: int
    avg_review_score: float


class CategoryReviewPoint(BaseModel):
    category: str
    review_count: int
    avg_review_score: float


class ReviewsOverviewResponse(BaseModel):
    filters: AppliedFiltersEcho
    total_reviews: int
    average_review_score: float | None
    review_distribution: list[ReviewScoreCount]
    delay_vs_review: list[DelayVsReviewPoint]
    category_reviews: list[CategoryReviewPoint]


class SegmentProfilePoint(BaseModel):
    cluster_id: int
    segment_label: str
    customer_count: int
    customer_share_pct: float
    mean_recency_days: float
    mean_frequency: float
    repeat_customer_pct: float
    mean_monetary: float
    total_revenue: float
    revenue_share_pct: float


class SegmentationSummaryResponse(BaseModel):
    model_name: str
    model_type: str
    model_version: str
    trained_at: str
    reference_date: str
    customers_clustered: int
    optimal_k: int
    evaluation_metrics: dict[str, Any]
    segments: list[SegmentProfilePoint]
