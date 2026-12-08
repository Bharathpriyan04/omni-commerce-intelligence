"""Health check endpoint."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Response, status

from app.config import get_settings
from app.database import check_database_connection
from app.schemas.common import HealthResponse
from app.services.ml_inference_service import get_ml_manager

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service, PostgreSQL, and ML artifact health check",
    description="Verifies API responsiveness, PostgreSQL connectivity, and availability of saved ML artifacts.",
)
def health_check(response: Response) -> HealthResponse:
    settings = get_settings()
    db_ok, _ = check_database_connection()
    models_count = get_ml_manager().loaded_model_count()
    overall = "healthy" if db_ok and models_count == 3 else "degraded"
    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return HealthResponse(
        status=overall,
        service=settings.app_name,
        version=settings.app_version,
        database="connected" if db_ok else "unavailable",
        models_loaded=models_count,
        timestamp_utc=datetime.now(timezone.utc),
    )
