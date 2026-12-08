"""Pydantic request and response schemas for Machine Learning endpoints."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.analytics import SegmentProfilePoint


class ForecastPoint(BaseModel):
    date: str
    predicted_revenue: float
    lower_bound_95: float
    upper_bound_95: float
    is_forecast: bool = True


class ForecastResponse(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "model_name": "sales_forecasting_daily_revenue",
                "model_type": "Random Forest Regressor",
                "model_version": "1.0.0",
                "trained_at": "2026-12-07T16:44:18.963826+00:00",
                "horizon_days": 7,
                "is_forecast": True,
                "disclaimer": "Values represent statistical forecasts generated from historical Olist sales, not actual revenue.",
                "test_metrics": {"mae": 5851.37, "rmse": 7425.65, "mape_pct": 18.03},
                "predictions": [
                    {
                        "date": "2018-08-20",
                        "predicted_revenue": 43200.21,
                        "lower_bound_95": 28572.12,
                        "upper_bound_95": 57828.31,
                        "is_forecast": True,
                    }
                ],
            }
        }
    )

    model_name: str
    model_type: str
    model_version: str
    trained_at: str
    horizon_days: int
    is_forecast: bool = True
    disclaimer: str
    test_metrics: dict[str, Any]
    predictions: list[ForecastPoint]


class MLSegmentsResponse(BaseModel):
    model_name: str
    model_type: str
    model_version: str
    trained_at: str
    customers_clustered: int
    optimal_k: int
    metrics: dict[str, Any]
    segments: list[SegmentProfilePoint]


class InactivityPredictRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "customer_unique_id": "cust_sample_001",
                "recency_at_cutoff_days": 45.0,
                "tenure_days": 120.0,
                "past_order_count": 2,
                "past_total_spend": 320.50,
                "past_avg_order_value": 160.25,
                "past_total_items": 3,
                "past_distinct_categories": 2,
                "past_avg_review_score": 4.5,
                "has_review_history": 1,
                "past_late_delivery_rate": 0.0,
                "past_avg_delivery_days": 9.5,
                "past_credit_card_share": 1.0,
                "past_max_installments": 3,
                "customer_state": "SP",
            }
        }
    )

    customer_unique_id: str | None = Field(default=None, max_length=64)
    recency_at_cutoff_days: float = Field(ge=0.0, le=2000.0)
    tenure_days: float = Field(ge=0.0, le=2000.0)
    past_order_count: int = Field(ge=1, le=500)
    past_total_spend: float = Field(ge=0.0, le=500000.0)
    past_avg_order_value: float = Field(ge=0.0, le=100000.0)
    past_total_items: int = Field(ge=1, le=1000)
    past_distinct_categories: int = Field(ge=1, le=100)
    past_avg_review_score: float | None = Field(default=None, ge=1.0, le=5.0)
    has_review_history: Literal[0, 1] = 1
    past_late_delivery_rate: float = Field(ge=0.0, le=1.0)
    past_avg_delivery_days: float | None = Field(default=None, ge=0.0, le=365.0)
    past_credit_card_share: float = Field(ge=0.0, le=1.0)
    past_max_installments: int = Field(ge=0, le=48)
    customer_state: str = Field(pattern=r"^[A-Za-z]{2}$")

    @field_validator("customer_state")
    @classmethod
    def uppercase_state(cls, v: str) -> str:
        return v.upper()


class InactivityPredictResponse(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "customer_unique_id": "cust_sample_001",
                "inactivity_risk_score": 0.4215,
                "predicted_inactive": 0,
                "risk_tier": "Low Risk (Higher Return Propensity)",
                "model_name": "customer_inactivity_risk_classifier",
                "model_type": "Logistic Regression (Balanced)",
                "model_version": "1.0.0",
                "experimental_disclaimer": (
                    "Experimental historical inactivity proxy only — predicts likelihood of zero repeat "
                    "orders in a subsequent 6-month window, NOT verified customer churn or account cancellation."
                ),
            }
        }
    )

    customer_unique_id: str | None
    inactivity_risk_score: float
    predicted_inactive: int
    risk_tier: str
    model_name: str
    model_type: str
    model_version: str
    experimental_disclaimer: str


class ModelRegistryItem(BaseModel):
    id: int
    model_name: str
    model_type: str
    model_version: str
    dataset_cutoff: str | None
    trained_at: str
    status: str
    is_active: bool
    metrics: dict[str, Any]
    parameters: dict[str, Any] | None = None


class ModelsListResponse(BaseModel):
    total_models: int
    models: list[ModelRegistryItem]
