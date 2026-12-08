"""Delivery intelligence endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import parse_global_filters
from app.database import get_db
from app.schemas.analytics import DeliveryOverviewResponse
from app.schemas.common import ErrorResponse, GlobalFilterParams
from app.services.analytics_service import get_delivery_overview

router = APIRouter(prefix="/delivery", tags=["Delivery Intelligence"])


@router.get(
    "/overview",
    response_model=DeliveryOverviewResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid filter parameters"},
        503: {"model": ErrorResponse, "description": "Database unavailable"},
    },
    summary="Delivery duration, late percentage, and estimated vs actual performance",
    description=(
        "Evaluates delivery lead times across delivered orders with non-null delivery dates, "
        "comparing actual vs estimated delivery dates by state and delay bucket."
    ),
)
def delivery_overview(
    filters: GlobalFilterParams = Depends(parse_global_filters),
    db: Session = Depends(get_db),
) -> DeliveryOverviewResponse:
    return get_delivery_overview(db=db, filters=filters)
