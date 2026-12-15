"""Phase 6 ML inference service loading saved Joblib artifacts safely."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import DatabaseUnavailableError, ModelArtifactError
from app.schemas.analytics import SegmentProfilePoint, SegmentationSummaryResponse
from app.schemas.ml import (
    ForecastPoint,
    ForecastResponse,
    InactivityPredictRequest,
    InactivityPredictResponse,
    MLSegmentsResponse,
    ModelRegistryItem,
    ModelsListResponse,
)
from app.services.churn import predict_inactivity_risk
from app.services.forecasting import forecast_future_horizon
from app.services.segmentation import compute_rfm_dataframe, predict_customer_segment

EXPERIMENTAL_CHURN_DISCLAIMER = (
    "Experimental historical inactivity proxy only — predicts likelihood of zero repeat "
    "orders in a subsequent 6-month window, NOT verified customer churn or account cancellation."
)


class MLModelManager:
    """Thread-safe lazy cache for saved Joblib model bundles (never exposes filesystem paths)."""

    def __init__(self, models_dir: Path | None = None) -> None:
        self._models_dir = models_dir or get_settings().trained_models_dir
        self._cache: dict[str, dict[str, Any]] = {}
        self._segmentation_summary_cache: SegmentationSummaryResponse | None = None

    def set_models_dir(self, models_dir: Path) -> None:
        """Override model artifact directory (primarily for testing missing-model scenarios)."""
        self._models_dir = models_dir
        self._cache.clear()
        self._segmentation_summary_cache = None

    def _load_bundle(self, filename: str) -> dict[str, Any]:
        if filename in self._cache:
            return self._cache[filename]
        artifact_path = self._models_dir / filename
        if not artifact_path.exists():
            raise ModelArtifactError(f"Required trained model '{filename}' is not available.")
        try:
            bundle = joblib.load(artifact_path)
        except Exception as exc:
            raise ModelArtifactError(f"Failed to load trained model '{filename}'.") from exc
        if not isinstance(bundle, dict):
            raise ModelArtifactError(f"Trained model '{filename}' has an unexpected format.")
        self._cache[filename] = bundle
        return bundle

    def loaded_model_count(self) -> int:
        count = 0
        for fname in ("customer_segmentation.joblib", "sales_forecasting.joblib", "customer_inactivity.joblib"):
            if (self._models_dir / fname).exists():
                count += 1
        return count

    def predict_sales_forecast(self, horizon: int) -> ForecastResponse:
        bundle = self._load_bundle("sales_forecasting.joblib")
        history_tail = bundle.get("history_tail")
        model = bundle.get("model")
        if not history_tail or model is None:
            raise ModelArtifactError("Sales forecasting model bundle is incomplete.")

        history_df = pd.DataFrame(history_tail)
        future_df = forecast_future_horizon(
            history_series=history_df,
            model=model,
            horizon_days=horizon,
            residual_std=float(bundle.get("residual_std", 0.0)),
        )
        return ForecastResponse(
            model_name=str(bundle["model_name"]),
            model_type=str(bundle["best_model_type"]),
            model_version=str(bundle["model_version"]),
            trained_at=str(bundle["trained_at"]),
            horizon_days=horizon,
            is_forecast=True,
            disclaimer="Values represent statistical forecasts generated from historical Olist sales, not actual revenue.",
            test_metrics=dict(bundle.get("test_metrics", {})),
            predictions=[
                ForecastPoint(
                    date=str(row["ds"]),
                    predicted_revenue=float(row["forecast_revenue"]),
                    lower_bound_95=float(row["lower_bound_95"]),
                    upper_bound_95=float(row["upper_bound_95"]),
                    is_forecast=True,
                )
                for row in future_df.to_dict("records")
            ],
        )

    def get_segmentation_summary(self, db: Session) -> SegmentationSummaryResponse:
        bundle = self._load_bundle("customer_segmentation.joblib")
        if self._segmentation_summary_cache is not None:
            return self._segmentation_summary_cache

        try:
            rfm_df, _ = compute_rfm_dataframe(sa_engine=db.get_bind())
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError() from exc

        if rfm_df.empty:
            return SegmentationSummaryResponse(
                model_name=str(bundle["model_name"]),
                model_type=f"KMeans (k={bundle['optimal_k']})",
                model_version=str(bundle["model_version"]),
                trained_at=str(bundle["trained_at"]),
                reference_date=str(bundle["reference_date"]),
                customers_clustered=0,
                optimal_k=int(bundle["optimal_k"]),
                evaluation_metrics=dict(bundle.get("metrics", {})),
                segments=[],
            )

        scored = predict_customer_segment(rfm_df, bundle)
        grouped = (
            scored.groupby(["cluster_id", "segment_label"], as_index=False)
            .agg(
                customer_count=("customer_unique_id", "count"),
                mean_recency_days=("recency_days", "mean"),
                mean_frequency=("frequency", "mean"),
                repeat_customer_pct=("frequency", lambda s: float((s > 1).mean() * 100.0)),
                mean_monetary=("monetary", "mean"),
                total_revenue=("monetary", "sum"),
            )
            .sort_values("total_revenue", ascending=False)
            .reset_index(drop=True)
        )
        total_cust = int(grouped["customer_count"].sum())
        total_rev = float(grouped["total_revenue"].sum()) or 1.0

        segments = [
            SegmentProfilePoint(
                cluster_id=int(r["cluster_id"]),
                segment_label=str(r["segment_label"]),
                customer_count=int(r["customer_count"]),
                customer_share_pct=round(int(r["customer_count"]) / total_cust * 100.0, 2) if total_cust else 0.0,
                mean_recency_days=round(float(r["mean_recency_days"]), 2),
                mean_frequency=round(float(r["mean_frequency"]), 2),
                repeat_customer_pct=round(float(r["repeat_customer_pct"]), 2),
                mean_monetary=round(float(r["mean_monetary"]), 2),
                total_revenue=round(float(r["total_revenue"]), 2),
                revenue_share_pct=round(float(r["total_revenue"]) / total_rev * 100.0, 2),
            )
            for r in grouped.to_dict("records")
        ]

        summary = SegmentationSummaryResponse(
            model_name=str(bundle["model_name"]),
            model_type=f"KMeans (k={bundle['optimal_k']})",
            model_version=str(bundle["model_version"]),
            trained_at=str(bundle["trained_at"]),
            reference_date=str(bundle["reference_date"]),
            customers_clustered=total_cust,
            optimal_k=int(bundle["optimal_k"]),
            evaluation_metrics=dict(bundle.get("metrics", {})),
            segments=segments,
        )
        self._segmentation_summary_cache = summary
        return summary

    def get_ml_segments(self, db: Session) -> MLSegmentsResponse:
        summary = self.get_segmentation_summary(db)
        return MLSegmentsResponse(
            model_name=summary.model_name,
            model_type=summary.model_type,
            model_version=summary.model_version,
            trained_at=summary.trained_at,
            customers_clustered=summary.customers_clustered,
            optimal_k=summary.optimal_k,
            metrics=summary.evaluation_metrics,
            segments=summary.segments,
        )

    def predict_inactivity(self, req: InactivityPredictRequest) -> InactivityPredictResponse:
        bundle = self._load_bundle("customer_inactivity.joblib")
        payload_df = pd.DataFrame([req.model_dump()])
        scored_df = predict_inactivity_risk(payload_df, bundle)
        row = scored_df.iloc[0]
        return InactivityPredictResponse(
            customer_unique_id=req.customer_unique_id,
            inactivity_risk_score=float(row["inactivity_risk_score"]),
            predicted_inactive=int(row["predicted_inactive"]),
            risk_tier=str(row["risk_tier"]),
            model_name=str(bundle["model_name"]),
            model_type=str(bundle["model_type"]),
            model_version=str(bundle["model_version"]),
            experimental_disclaimer=EXPERIMENTAL_CHURN_DISCLAIMER,
        )

    def list_registered_models(self, db: Session, include_inactive: bool = False) -> ModelsListResponse:
        where_sql = "" if include_inactive else "WHERE is_active = TRUE"
        query_sql = f"""
            SELECT id, model_name, model_type, model_version, dataset_cutoff,
                   trained_at, status, is_active, metrics_json, parameters_json
            FROM model_metrics
            {where_sql}
            ORDER BY id DESC
        """
        try:
            rows = db.execute(text(query_sql)).fetchall()
            if not rows:
                total_existing = int(db.execute(text("SELECT COUNT(*) FROM model_metrics")).scalar_one())
                if total_existing == 0:
                    try:
                        from app.utils.register_existing_models import register_existing_models_if_missing

                        register_existing_models_if_missing(sa_engine=db.get_bind())
                        rows = db.execute(text(query_sql)).fetchall()
                    except Exception:
                        pass
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError() from exc

        items = [
            ModelRegistryItem(
                id=int(r._mapping["id"]),
                model_name=str(r._mapping["model_name"]),
                model_type=str(r._mapping["model_type"]),
                model_version=str(r._mapping["model_version"]),
                dataset_cutoff=r._mapping["dataset_cutoff"].isoformat() if r._mapping["dataset_cutoff"] else None,
                trained_at=r._mapping["trained_at"].isoformat(),
                status=str(r._mapping["status"]),
                is_active=bool(r._mapping["is_active"]),
                metrics=dict(r._mapping["metrics_json"] or {}),
                parameters=dict(r._mapping["parameters_json"]) if r._mapping["parameters_json"] else None,
            )
            for r in rows
        ]
        return ModelsListResponse(total_models=len(items), models=items)


@lru_cache(maxsize=1)
def get_ml_manager() -> MLModelManager:
    return MLModelManager()
