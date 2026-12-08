"""Machine Learning inference and model registry endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.common import ErrorResponse
from app.schemas.ml import (
    ForecastResponse,
    InactivityPredictRequest,
    InactivityPredictResponse,
    MLSegmentsResponse,
    ModelsListResponse,
)
from app.services.ml_inference_service import MLModelManager, get_ml_manager

router = APIRouter(prefix="/ml", tags=["Machine Learning"])


@router.get(
    "/forecast",
    response_model=ForecastResponse,
    responses={
        422: {"model": ErrorResponse, "description": "Horizon out of allowed bounds (1-90 days)"},
        503: {"model": ErrorResponse, "description": "Forecasting model artifact unavailable"},
    },
    summary="Generate future daily revenue forecasts using saved ML model",
    description=(
        "Uses the saved chronological sales forecasting model to project future daily revenue "
        "for the requested horizon (1-90 days), with 95% uncertainty bounds."
    ),
)
def get_sales_forecast(
    horizon: int = Query(default=30, ge=1, le=90, description="Forecast horizon in days (1-90)"),
    ml_manager: MLModelManager = Depends(get_ml_manager),
) -> ForecastResponse:
    return ml_manager.predict_sales_forecast(horizon=horizon)


@router.get(
    "/segments",
    response_model=MLSegmentsResponse,
    responses={
        503: {"model": ErrorResponse, "description": "Segmentation model artifact or database unavailable"},
    },
    summary="Return customer segmentation results from saved K-Means model",
    description="Returns segment labels, customer counts, and evaluation metrics from the saved RFM + K-Means model.",
)
def get_ml_segments(
    db: Session = Depends(get_db),
    ml_manager: MLModelManager = Depends(get_ml_manager),
) -> MLSegmentsResponse:
    return ml_manager.get_ml_segments(db=db)


@router.post(
    "/inactivity/predict",
    response_model=InactivityPredictResponse,
    responses={
        422: {"model": ErrorResponse, "description": "Invalid customer feature payload"},
        503: {"model": ErrorResponse, "description": "Inactivity classifier artifact unavailable"},
    },
    summary="Predict historical purchasing inactivity risk for a customer profile",
    description=(
        "Scores customer purchasing features using the saved inactivity classification pipeline. "
        "Represents an experimental historical inactivity proxy, NOT verified customer churn."
    ),
)
def predict_customer_inactivity(
    payload: InactivityPredictRequest,
    ml_manager: MLModelManager = Depends(get_ml_manager),
) -> InactivityPredictResponse:
    return ml_manager.predict_inactivity(payload)


@router.get(
    "/models",
    response_model=ModelsListResponse,
    responses={
        503: {"model": ErrorResponse, "description": "Database unavailable"},
    },
    summary="List registered ML models and evaluation metrics",
    description="Queries PostgreSQL model_metrics for model metadata and evaluation metrics without exposing server file paths.",
)
def list_ml_models(
    include_inactive: bool = Query(default=False, description="Include historical superseded model runs"),
    db: Session = Depends(get_db),
    ml_manager: MLModelManager = Depends(get_ml_manager),
) -> ModelsListResponse:
    return ml_manager.list_registered_models(db=db, include_inactive=include_inactive)
