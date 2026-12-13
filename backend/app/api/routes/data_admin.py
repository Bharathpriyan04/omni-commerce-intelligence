"""Data management: public status/import history, admin-only upload and refresh."""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.cache import analytics_cache
from app.core.exceptions import DatabaseUnavailableError, DomainValidationError
from app.core.security import require_admin
from app.database import engine, get_db
from app.schemas.common import ErrorResponse
from app.services.funnel_loader import load_funnel_bytes

router = APIRouter(prefix="/data", tags=["Data Management"])

TABLES = [
    "orders", "order_items", "payments", "reviews", "customers", "sellers", "products",
    "product_categories", "geolocation", "marketing_leads", "closed_deals",
]


class ImportRecord(BaseModel):
    id: int
    dataset_source: str
    imported_at: datetime
    status: str
    total_raw_records: int
    total_cleaned_records: int
    records_removed: int


class DataStatus(BaseModel):
    table_counts: dict[str, int]
    materialized_view_rows: int | None
    imports: list[ImportRecord]


@router.get(
    "/status",
    response_model=DataStatus,
    responses={503: {"model": ErrorResponse}},
    summary="Row counts per table and recent import history",
)
def data_status(db: Session = Depends(get_db)) -> DataStatus:
    try:
        counts = {t: int(db.execute(text(f"SELECT COUNT(*) FROM {t}")).scalar_one()) for t in TABLES}  # fixed list
        mv = db.execute(text("SELECT COUNT(*) FROM mv_order_fact_summary")).scalar_one()
        rows = db.execute(
            text(
                "SELECT id, dataset_source, imported_at, status, total_raw_records, total_cleaned_records, "
                "records_removed FROM data_import_history ORDER BY imported_at DESC LIMIT 25"
            )
        ).all()
    except SQLAlchemyError as exc:
        raise DatabaseUnavailableError() from exc
    return DataStatus(
        table_counts=counts,
        materialized_view_rows=int(mv),
        imports=[ImportRecord(**dict(r._mapping)) for r in rows],
    )


class RefreshResult(BaseModel):
    materialized_view_rows: int


@router.post("/refresh", response_model=RefreshResult, summary="Refresh analytics view and clear caches (admin)")
def refresh(_admin: str = Depends(require_admin), db: Session = Depends(get_db)) -> RefreshResult:
    try:
        db.execute(text("REFRESH MATERIALIZED VIEW mv_order_fact_summary"))
        db.commit()
        rows = int(db.execute(text("SELECT COUNT(*) FROM mv_order_fact_summary")).scalar_one())
    except SQLAlchemyError as exc:
        db.rollback()
        raise DatabaseUnavailableError() from exc
    analytics_cache.clear()
    return RefreshResult(materialized_view_rows=rows)


async def _read_limited(upload: UploadFile, label: str) -> bytes:
    limit = get_settings().max_upload_size_mb * 1024 * 1024
    data = await upload.read(limit + 1)
    if len(data) > limit:
        raise DomainValidationError(f"{label}: file exceeds the {get_settings().max_upload_size_mb} MB limit.")
    if not (upload.filename or "").lower().endswith(".csv"):
        raise DomainValidationError(f"{label}: only .csv files are accepted.")
    return data


class FunnelUploadResult(BaseModel):
    marketing_leads: int
    closed_deals: int
    import_hash: str


@router.post(
    "/upload/marketing-funnel",
    response_model=FunnelUploadResult,
    summary="Replace marketing funnel data from two CSV files (admin)",
)
async def upload_funnel(
    leads: UploadFile = File(..., description="olist_marketing_qualified_leads_dataset.csv"),
    deals: UploadFile = File(..., description="olist_closed_deals_dataset.csv"),
    admin: str = Depends(require_admin),
) -> FunnelUploadResult:
    leads_bytes = await _read_limited(leads, "leads file")
    deals_bytes = await _read_limited(deals, "closed deals file")
    try:
        result = load_funnel_bytes(engine, leads_bytes, deals_bytes, source=f"upload:{admin}")
    except SQLAlchemyError as exc:
        raise DatabaseUnavailableError() from exc
    analytics_cache.clear()
    return FunnelUploadResult(**result)
