"""Data-quality audit endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.common import ErrorResponse
from app.services.kpi_audit import KpiAuditReport, run_kpi_audit

router = APIRouter(prefix="/audit", tags=["Audit"])


@router.get(
    "/kpis",
    response_model=KpiAuditReport,
    responses={503: {"model": ErrorResponse, "description": "Database unavailable"}},
    summary="Reconcile dashboard KPIs against independent SQL",
    description=(
        "Recomputes each headline KPI directly from base tables and compares it with the value the "
        "dashboard serves from the materialized view. Also reports whether the view is stale."
    ),
)
def kpi_audit(db: Session = Depends(get_db)) -> KpiAuditReport:
    return run_kpi_audit(db)
