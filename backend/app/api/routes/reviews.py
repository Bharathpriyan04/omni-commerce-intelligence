"""Customer review analytics endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import parse_global_filters
from app.database import get_db
from app.schemas.analytics import ReviewsOverviewResponse
from app.schemas.common import ErrorResponse, GlobalFilterParams
from app.services.analytics_service import get_reviews_overview

router = APIRouter(prefix="/reviews", tags=["Review Analytics"])


@router.get(
    "/overview",
    response_model=ReviewsOverviewResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid filter parameters"},
        503: {"model": ErrorResponse, "description": "Database unavailable"},
    },
    summary="Review score distribution, category scores, and delivery delay impact",
    description=(
        "Provides overall review distribution (1-5 stars), category-level average scores, "
        "and how delivery timeliness correlates with review scores."
    ),
)
def reviews_overview(
    filters: GlobalFilterParams = Depends(parse_global_filters),
    db: Session = Depends(get_db),
) -> ReviewsOverviewResponse:
    return get_reviews_overview(db=db, filters=filters)
