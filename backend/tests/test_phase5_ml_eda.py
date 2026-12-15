"""Phase 5 automated tests for EDA, RFM segmentation, forecasting, inactivity, and DB integration."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path, PureWindowsPath

import joblib
import numpy as np
import pandas as pd
from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import PROJECT_ROOT, get_settings  # noqa: E402
from app.database import engine  # noqa: E402
from app.services.churn import (  # noqa: E402
    CUTOFF_TIMESTAMP,
    MIN_HISTORY_FIRST_PURCHASE,
    build_inactivity_dataset,
    predict_inactivity_risk,
)
from app.services.forecasting import (  # noqa: E402
    build_lag_features,
    chronological_split,
    compute_forecast_metrics,
    forecast_future_horizon,
    load_daily_revenue_series,
)
from app.services.segmentation import (  # noqa: E402
    compute_rfm_dataframe,
    predict_customer_segment,
)


class Phase5EdaAndMlTests(unittest.TestCase):
    def test_eda_outputs_and_revenue_reconciliation(self) -> None:
        settings = get_settings()
        eda_json = settings.reports_dir / "eda_summary.json"
        eda_md = settings.reports_dir / "eda_report.md"
        self.assertTrue(eda_json.exists())
        self.assertTrue(eda_md.exists())
        summary = json.loads(eda_json.read_text(encoding="utf-8"))
        self.assertEqual(summary["sales_kpis"]["total_all_orders"], 99441)
        self.assertEqual(summary["sales_kpis"]["total_delivered_orders"], 96478)
        self.assertGreater(summary["sales_kpis"]["total_revenue_payments_brl"], 15_000_000.0)
        # Ensure charts exist
        # Chart paths are stored relative to reports/. Older summaries stored absolute
        # Windows paths (e.g. D:\...\reports\visualizations\eda\x.html), so resolve both forms.
        for chart_path in summary["charts"].values():
            win_parts = PureWindowsPath(chart_path).parts
            if "visualizations" in win_parts:
                rel = Path(*win_parts[win_parts.index("visualizations"):])
            else:
                rel = Path(chart_path)
            self.assertTrue((settings.reports_dir / rel).exists(), msg=chart_path)

    def test_rfm_calculations_and_segmentation_model_load_predict(self) -> None:
        rfm_df, ref_dt = compute_rfm_dataframe(sa_engine=engine)
        self.assertEqual(len(rfm_df), 93358)
        self.assertTrue((rfm_df["recency_days"] >= 0).all())
        self.assertTrue((rfm_df["frequency"] >= 1).all())
        self.assertTrue((rfm_df["monetary"] >= 0).all())
        self.assertEqual(rfm_df["customer_unique_id"].nunique(), len(rfm_df))

        artifact = PROJECT_ROOT / "trained_models" / "customer_segmentation.joblib"
        self.assertTrue(artifact.exists())
        bundle = joblib.load(artifact)
        preds = predict_customer_segment(rfm_df.head(20), bundle)
        self.assertEqual(len(preds), 20)
        self.assertTrue(preds["segment_label"].notna().all())

    def test_forecasting_chronological_splits_metrics_and_model_load(self) -> None:
        series_df = load_daily_revenue_series(sa_engine=engine)
        self.assertEqual(len(series_df), 592)
        feat_df = build_lag_features(series_df)
        # Verify lag_1 at row t equals revenue at row t-1 (strictly causal)
        self.assertAlmostEqual(float(feat_df.iloc[30]["lag_1"]), float(feat_df.iloc[29]["revenue"]), places=2)

        train_df, val_df, test_df = chronological_split(feat_df)
        self.assertLess(train_df["ds"].max(), val_df["ds"].min())
        self.assertLess(val_df["ds"].max(), test_df["ds"].min())

        metrics = compute_forecast_metrics(np.array([100.0, 200.0]), np.array([110.0, 180.0]))
        self.assertAlmostEqual(metrics["mae"], 15.0, places=2)
        self.assertAlmostEqual(metrics["mape_pct"], 10.0, places=2)

        artifact = PROJECT_ROOT / "trained_models" / "sales_forecasting.joblib"
        self.assertTrue(artifact.exists())
        bundle = joblib.load(artifact)
        future_df = forecast_future_horizon(
            series_df, bundle["model"], horizon_days=7, residual_std=bundle["residual_std"]
        )
        self.assertEqual(len(future_df), 7)
        self.assertTrue(future_df["is_forecast"].all())
        self.assertTrue((future_df["upper_bound_95"] >= future_df["forecast_revenue"]).all())

    def test_inactivity_target_leakage_prevention_and_model_load(self) -> None:
        df = build_inactivity_dataset(sa_engine=engine)
        cutoff = pd.Timestamp(CUTOFF_TIMESTAMP)
        min_hist = pd.Timestamp(MIN_HISTORY_FIRST_PURCHASE)
        # Every included customer must have first purchase <= min_history and last_purchase <= cutoff
        self.assertTrue((pd.to_datetime(df["first_purchase_ts"], utc=True) <= min_hist).all())
        self.assertTrue((pd.to_datetime(df["last_purchase_ts"], utc=True) <= cutoff).all())
        self.assertTrue((df["recency_at_cutoff_days"] >= 0).all())
        self.assertTrue((df["tenure_days"] >= 30.0).all())
        self.assertEqual(set(df["is_inactive_future"].unique()), {0, 1})

        artifact = PROJECT_ROOT / "trained_models" / "customer_inactivity.joblib"
        self.assertTrue(artifact.exists())
        bundle = joblib.load(artifact)
        preds = predict_inactivity_risk(df.head(25), bundle)
        self.assertEqual(len(preds), 25)
        self.assertTrue(preds["inactivity_risk_score"].between(0.0, 1.0).all())

    def test_model_metrics_db_registration_and_docs_exist(self) -> None:
        with engine.connect() as conn:
            rows = conn.execute(
                text("SELECT model_name, artifact_path, is_active FROM model_metrics WHERE is_active = TRUE")
            ).fetchall()
        active_names = {r._mapping["model_name"]: r._mapping["artifact_path"] for r in rows}
        self.assertIn("customer_segmentation_rfm_kmeans", active_names)
        self.assertIn("sales_forecasting_daily_revenue", active_names)
        self.assertIn("customer_inactivity_risk_classifier", active_names)
        for rel_path in active_names.values():
            self.assertTrue((PROJECT_ROOT / rel_path).exists(), msg=rel_path)

        reports_dir = get_settings().reports_dir
        for doc_name in [
            "eda_report.md",
            "customer_segmentation_report.md",
            "sales_forecasting_report.md",
            "inactivity_prediction_report.md",
            "model_comparison_report.md",
        ]:
            self.assertTrue((reports_dir / doc_name).exists(), msg=doc_name)


if __name__ == "__main__":
    unittest.main()
