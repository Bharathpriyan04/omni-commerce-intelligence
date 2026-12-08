"""Sales analytics endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import parse_global_filters
from app.database import get_db
from app.schemas.analytics import SalesOverviewResponse
from app.schemas.common import ErrorResponse, GlobalFilterParams
from app.services.analytics_service import get_sales_overview

router = APIRouter(prefix="/sales", tags=["Sales Analytics"])


@router.get(
    "/overview",
    response_model=SalesOverviewResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid filter parameters"},
        503: {"model": ErrorResponse, "description": "Database unavailable"},
    },
    summary="Sales trends, category, state, and payment analytics",
    description=(
        "Provides monthly and daily revenue trends, top category revenues, state-level sales, "
        "payment method breakdown, and order status distribution using order-level payment aggregation."
    ),
)
def sales_overview(
    filters: GlobalFilterParams = Depends(parse_global_filters),
    db: Session = Depends(get_db),
) -> SalesOverviewResponse:
    return get_sales_overview(db=db, filters=filters)
