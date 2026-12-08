"""Shared Pydantic schemas for filters, pagination, health, and errors."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

VALID_ORDER_STATUSES = (
    "delivered",
    "shipped",
    "canceled",
    "unavailable",
    "invoiced",
    "processing",
    "created",
    "approved",
)


class GlobalFilterParams(BaseModel):
    """Validated analytics filter parameters."""

    start_date: date | None = Field(default=None, description="Inclusive purchase start date (YYYY-MM-DD)")
    end_date: date | None = Field(default=None, description="Inclusive purchase end date (YYYY-MM-DD)")
    category: str | None = Field(
        default=None,
        min_length=1,
        max_length=120,
        description="English product category name (e.g., health_beauty) or 'uncategorized'",
    )
    state: str | None = Field(
        default=None,
        pattern=r"^[A-Za-z]{2}$",
        description="Two-letter Brazilian customer state code (e.g., SP, RJ)",
    )
    order_status: Literal[
        "delivered",
        "shipped",
        "canceled",
        "unavailable",
        "invoiced",
        "processing",
        "created",
        "approved",
    ] | None = Field(
        default=None,
        description="Order status filter. When omitted, revenue KPIs default to completed ('delivered') orders.",
    )

    @model_validator(mode="after")
    def validate_dates_and_normalize(self) -> "GlobalFilterParams":
        if self.start_date and self.end_date and self.start_date > self.end_date:
            raise ValueError("start_date must be less than or equal to end_date.")
        if self.state:
            self.state = self.state.upper()
        if self.category:
            self.category = self.category.strip().lower()
        return self


class PaginationMeta(BaseModel):
    page: int
    page_size: int
    total_items: int
    total_pages: int


class ErrorResponse(BaseModel):
    error: str
    message: str
    details: Any | None = None


class HealthResponse(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "status": "healthy",
                "service": "Omni-Commerce Intelligence API",
                "version": "1.0.0",
                "database": "connected",
                "models_loaded": 3,
                "timestamp_utc": "2026-12-07T17:00:00+00:00",
            }
        }
    )

    status: Literal["healthy", "degraded"]
    service: str
    version: str
    database: Literal["connected", "unavailable"]
    models_loaded: int
    timestamp_utc: datetime
