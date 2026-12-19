"""FastAPI application entrypoint for Omni-Commerce Intelligence."""

from __future__ import annotations

import os
import threading
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api import api_router
from app.config import get_settings
from app.core.cache import analytics_cache
from app.core.exceptions import AppError
from app.core.logging_config import configure_logging
from app.core.rate_limit import RateLimitMiddleware
from app.services.ml_inference_service import get_ml_manager

settings = get_settings()
logger = configure_logging()

_bootstrap_lock = threading.Lock()


def _run_background_bootstrap() -> None:
    """Populate an empty production DB once from verified datasets/bundle archives."""
    if not _bootstrap_lock.acquire(blocking=False):
        return
    try:
        from scripts.bootstrap_data import BUNDLE_DIR, _already_loaded, main as bootstrap_main

        if not (BUNDLE_DIR / "olist_processed.tar.gz").exists():
            return
        if _already_loaded():
            return
        logger.info("auto_bootstrap_started")
        rc = bootstrap_main()
        analytics_cache.clear()
        get_ml_manager()._segmentation_summary_cache = None
        logger.info("auto_bootstrap_finished", extra={"return_code": rc})
    except Exception as exc:
        logger.warning("auto_bootstrap_skipped_or_failed", extra={"error_type": type(exc).__name__})
    finally:
        _bootstrap_lock.release()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if (
        settings.app_env == "production"
        and not os.getenv("PYTEST_CURRENT_TEST")
        and os.getenv("AUTO_BOOTSTRAP_ON_EMPTY", "true").lower() == "true"
    ):
        threading.Thread(target=_run_background_bootstrap, name="db-auto-bootstrap", daemon=True).start()
    yield

openapi_tags = [
    {"name": "Health", "description": "Service, database, and ML model readiness checks."},
    {"name": "Dashboard", "description": "Executive KPIs and filter metadata."},
    {"name": "Sales Analytics", "description": "Revenue trends, categories, states, and payment methods."},
    {"name": "Customer Intelligence", "description": "Repeat behavior, spending metrics, and customer table."},
    {"name": "Product Analytics", "description": "Product and category sales rankings."},
    {"name": "Delivery Intelligence", "description": "Delivery lead times and late-delivery rates."},
    {"name": "Review Analytics", "description": "Review distributions and delivery delay impact."},
    {"name": "Customer Segmentation", "description": "RFM + K-Means customer segment profiles."},
    {"name": "Machine Learning", "description": "Forecasting, segment summaries, inactivity risk scoring, and model registry."},
]

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "AI-Powered E-Commerce Business Analytics, Customer Behaviour, and Sales Intelligence Platform "
        "backed by PostgreSQL and Scikit-learn."
    ),
    openapi_tags=openapi_tags,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(RateLimitMiddleware)


@app.middleware("http")
async def structured_request_logging(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
    logger.info(
        "http_request",
        extra={
            "method": request.method,
            "path": request.url.path,
            "status_code": response.status_code,
            "duration_ms": duration_ms,
        },
    )
    return response


# Register CORSMiddleware last so it wraps outermost around rate-limiting/logging/routes
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.exception_handler(AppError)
async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
    logger.warning("app_error", extra={"error_type": exc.error_code})
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.error_code, "message": exc.message, "details": None},
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    sanitized = [
        {"loc": list(err.get("loc", [])), "msg": err.get("msg"), "type": err.get("type")}
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"error": "validation_error", "message": "Request validation failed.", "details": sanitized},
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_error_handler(_request: Request, exc: SQLAlchemyError) -> JSONResponse:
    logger.error("database_error", extra={"error_type": type(exc).__name__})
    return JSONResponse(
        status_code=503,
        content={
            "error": "database_unavailable",
            "message": "Database service is temporarily unavailable.",
            "details": None,
        },
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("unhandled_exception", extra={"error_type": type(exc).__name__})
    return JSONResponse(
        status_code=500,
        content={
            "error": "internal_server_error",
            "message": "An unexpected internal error occurred.",
            "details": None,
        },
    )


app.include_router(api_router)


@app.get("/", include_in_schema=False)
def root_info() -> dict[str, str]:
    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs",
        "health": "/api/health",
    }
