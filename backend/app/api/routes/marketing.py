"""Marketing funnel endpoints (open Olist Marketing Funnel dataset)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.common import ErrorResponse
from app.services.marketing_service import FunnelResponse, get_marketing_funnel

router = APIRouter(prefix="/marketing", tags=["Marketing"])


@router.get(
    "/funnel",
    response_model=FunnelResponse,
    responses={503: {"model": ErrorResponse, "description": "Database unavailable"}},
    summary="Marketing funnel: leads to closed deals",
)
def marketing_funnel(db: Session = Depends(get_db)) -> FunnelResponse:
    return get_marketing_funnel(db)
