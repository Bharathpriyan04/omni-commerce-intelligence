"""Shared FastAPI dependencies for query filters and validation."""

from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import Query
from pydantic import ValidationError

from app.core.exceptions import DomainValidationError
from app.schemas.common import GlobalFilterParams


def parse_global_filters(
    start_date: date | None = Query(default=None, description="Inclusive purchase start date (YYYY-MM-DD)"),
    end_date: date | None = Query(default=None, description="Inclusive purchase end date (YYYY-MM-DD)"),
    category: str | None = Query(
        default=None, min_length=1, max_length=120, description="English product category name"
    ),
    state: str | None = Query(
        default=None, description="Two-letter Brazilian customer state code (e.g., SP, RJ)"
    ),
    order_status: Literal[
        "delivered",
        "shipped",
        "canceled",
        "unavailable",
        "invoiced",
        "processing",
        "created",
        "approved",
    ]
    | None = Query(
        default=None,
        description="Order status filter; revenue endpoints default to 'delivered' when omitted.",
    ),
) -> GlobalFilterParams:
    """Validate global analytics filter query parameters."""
    try:
        return GlobalFilterParams(
            start_date=start_date,
            end_date=end_date,
            category=category,
            state=state,
            order_status=order_status,
        )
    except ValidationError as exc:
        raise DomainValidationError(str(exc.errors()[0].get("msg", "Invalid filter parameters."))) from exc
