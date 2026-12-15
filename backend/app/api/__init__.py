"""Top-level API router aggregating all v1 endpoints under /api."""

from fastapi import APIRouter

from app.api.routes import (
    audit,
    auth,
    data_admin,
    exports,
    customers,
    dashboard,
    delivery,
    health,
    marketing,
    ml,
    products,
    reviews,
    sales,
    segmentation,
)

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(audit.router)
api_router.include_router(auth.router)
api_router.include_router(data_admin.router)
api_router.include_router(exports.router)
api_router.include_router(marketing.router)
api_router.include_router(dashboard.router)
api_router.include_router(sales.router)
api_router.include_router(customers.router)
api_router.include_router(products.router)
api_router.include_router(delivery.router)
api_router.include_router(reviews.router)
api_router.include_router(segmentation.router)
api_router.include_router(ml.router)
