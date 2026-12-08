"""Product analytics endpoints."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import parse_global_filters
from app.database import get_db
from app.schemas.analytics import ProductsOverviewResponse
from app.schemas.common import ErrorResponse, GlobalFilterParams
from app.services.analytics_service import get_products_overview

router = APIRouter(prefix="/products", tags=["Product Analytics"])


@router.get(
    "/overview",
    response_model=ProductsOverviewResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid filter parameters"},
        422: {"model": ErrorResponse, "description": "Invalid pagination or sort option"},
        503: {"model": ErrorResponse, "description": "Database unavailable"},
    },
    summary="Product performance, category revenue, and paginated product table",
    description=(
        "Returns category-level revenue/units and a sortable, paginated table of top-performing products "
        "with average price and review score."
    ),
)
def products_overview(
    filters: GlobalFilterParams = Depends(parse_global_filters),
    page: int = Query(default=1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(default=20, ge=1, le=100, description="Rows per page (max 100)"),
    sort_by: Literal["revenue", "units", "price", "review"] = Query(
        default="revenue", description="Sort field for product table"
    ),
    search: str | None = Query(default=None, max_length=120, description="Filter by product ID or category"),
    db: Session = Depends(get_db),
) -> ProductsOverviewResponse:
    return get_products_overview(
        db=db, filters=filters, page=page, page_size=page_size, sort_by=sort_by, search=search
    )
