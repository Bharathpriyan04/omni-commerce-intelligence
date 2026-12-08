"""Main executive dashboard summary endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import parse_global_filters
from app.database import get_db
from app.schemas.analytics import DashboardSummaryResponse
from app.schemas.common import ErrorResponse, GlobalFilterParams
from app.services.analytics_service import get_dashboard_summary

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get(
    "/summary",
    response_model=DashboardSummaryResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid date range or filter parameter"},
        503: {"model": ErrorResponse, "description": "Database unavailable"},
    },
    summary="Executive dashboard KPI summary",
    description=(
        "Returns core KPIs (revenue, completed orders, unique customers, AOV, delivery timeliness, "
        "average review score) plus available filter values. Defaults to delivered orders for revenue."
    ),
)
def dashboard_summary(
    filters: GlobalFilterParams = Depends(parse_global_filters),
    db: Session = Depends(get_db),
) -> DashboardSummaryResponse:
    return get_dashboard_summary(db=db, filters=filters)
