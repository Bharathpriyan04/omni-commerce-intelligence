"""Idempotent helper to register existing Joblib models in PostgreSQL model_metrics without retraining."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.database import engine  # noqa: E402


def register_existing_models_if_missing(sa_engine=engine) -> dict[str, str]:
    """Ensure the 3 saved Joblib models are registered in model_metrics on a fresh database."""
    settings = get_settings()
    report_dir = settings.reports_dir
    models_dir = settings.trained_models_dir

    specs = [
        (
            "customer_segmentation_rfm_kmeans",
            "customer_segmentation.joblib",
            "customer_segmentation_summary.json",
        ),
        (
            "sales_forecasting_daily_revenue",
            "sales_forecasting.joblib",
            "sales_forecasting_summary.json",
        ),
        (
            "customer_inactivity_risk_classifier",
            "customer_inactivity.joblib",
            "inactivity_prediction_summary.json",
        ),
    ]

    status_map: dict[str, str] = {}
    with sa_engine.begin() as conn:
        for model_name, joblib_name, summary_name in specs:
            existing = conn.execute(
                text("SELECT COUNT(*) FROM model_metrics WHERE model_name = :m AND is_active = TRUE"),
                {"m": model_name},
            ).scalar_one()
            if existing > 0:
                status_map[model_name] = "already_registered"
                continue

            if not (models_dir / joblib_name).exists():
                status_map[model_name] = "skipped_missing_artifact"
                continue

            summary_path = report_dir / summary_name
            if not summary_path.exists():
                status_map[model_name] = "skipped_missing_summary"
                continue

            summary = json.loads(summary_path.read_text(encoding="utf-8"))
            if model_name == "customer_segmentation_rfm_kmeans":
                cutoff = summary.get("reference_date")
                metrics = summary.get("best_metrics", {})
                params = {"optimal_k": summary.get("optimal_k"), "k_evaluations": summary.get("k_evaluations")}
            elif model_name == "sales_forecasting_daily_revenue":
                cutoff = "2018-08-19T00:00:00+00:00"
                metrics = summary.get("best_test_metrics", {})
                params = {"comparisons": summary.get("model_comparisons"), "series_range": summary.get("series_range")}
            else:
                cutoff = summary.get("window_definition", {}).get("observation_cutoff")
                metrics = summary.get("best_test_metrics", {})
                params = {
                    "window_definition": summary.get("window_definition"),
                    "comparisons": summary.get("model_comparisons"),
                }

            conn.execute(
                text("""
                    INSERT INTO model_metrics (
                        model_name, model_type, model_version, dataset_cutoff,
                        trained_at, status, artifact_path, metrics_json, parameters_json, is_active
                    ) VALUES (
                        :model_name, :model_type, :model_version, :dataset_cutoff,
                        :trained_at, 'trained', :artifact_path, :metrics_json, :parameters_json, TRUE
                    )
                """),
                {
                    "model_name": model_name,
                    "model_type": summary["model_type"],
                    "model_version": summary["model_version"],
                    "dataset_cutoff": cutoff,
                    "trained_at": summary["trained_at"],
                    "artifact_path": f"trained_models/{joblib_name}",
                    "metrics_json": json.dumps(metrics),
                    "parameters_json": json.dumps(params),
                },
            )
            status_map[model_name] = "registered"

    return status_map


if __name__ == "__main__":
    print(json.dumps(register_existing_models_if_missing(), indent=2))
