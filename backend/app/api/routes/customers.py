"""Customer intelligence endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import parse_global_filters
from app.database import get_db
from app.schemas.analytics import CustomersOverviewResponse
from app.schemas.common import ErrorResponse, GlobalFilterParams
from app.services.analytics_service import get_customers_overview

router = APIRouter(prefix="/customers", tags=["Customer Intelligence"])


@router.get(
    "/overview",
    response_model=CustomersOverviewResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid filter parameters"},
        422: {"model": ErrorResponse, "description": "Invalid pagination bounds"},
        503: {"model": ErrorResponse, "description": "Database unavailable"},
    },
    summary="Customer behavior, repeat purchase rate, and paginated customer table",
    description=(
        "Computes unique customer counts, repeat vs one-time customers, purchase frequency distribution, "
        "state distribution, and a paginated customer ledger searchable by ID or city."
    ),
)
def customers_overview(
    filters: GlobalFilterParams = Depends(parse_global_filters),
    page: int = Query(default=1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(default=20, ge=1, le=100, description="Rows per page (max 100)"),
    search: str | None = Query(default=None, max_length=120, description="Filter by customer ID or city"),
    db: Session = Depends(get_db),
) -> CustomersOverviewResponse:
    return get_customers_overview(db=db, filters=filters, page=page, page_size=page_size, search=search)
