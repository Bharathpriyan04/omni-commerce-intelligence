"""Customer segmentation summary endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.analytics import SegmentationSummaryResponse
from app.schemas.common import ErrorResponse
from app.services.ml_inference_service import MLModelManager, get_ml_manager

router = APIRouter(prefix="/segmentation", tags=["Customer Segmentation"])


@router.get(
    "/summary",
    response_model=SegmentationSummaryResponse,
    responses={
        503: {"model": ErrorResponse, "description": "Database or segmentation model artifact unavailable"},
    },
    summary="RFM customer segment counts, shares, and revenue contributions",
    description=(
        "Loads the saved RFM + K-Means model artifact and returns customer counts, percentages, "
        "average RFM metrics, and revenue contributions for each business segment."
    ),
)
def segmentation_summary(
    db: Session = Depends(get_db),
    ml_manager: MLModelManager = Depends(get_ml_manager),
) -> SegmentationSummaryResponse:
    return ml_manager.get_segmentation_summary(db=db)
