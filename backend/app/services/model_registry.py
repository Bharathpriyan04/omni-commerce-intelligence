"""Phase 5 Part 5: Central Model Evaluation & Comparison Report Generator."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import PROJECT_ROOT, get_settings  # noqa: E402
from app.database import engine  # noqa: E402


def generate_model_comparison_report(report_dir: Path, sa_engine=engine) -> dict[str, Any]:
    """Assemble central model comparison report from saved summaries and PostgreSQL model_metrics."""
    seg = json.loads((report_dir / "customer_segmentation_summary.json").read_text(encoding="utf-8"))
    fcst = json.loads((report_dir / "sales_forecasting_summary.json").read_text(encoding="utf-8"))
    inact = json.loads((report_dir / "inactivity_prediction_summary.json").read_text(encoding="utf-8"))

    with sa_engine.connect() as conn:
        db_rows = [
            dict(r._mapping)
            for r in conn.execute(
                text(
                    "SELECT id, model_name, model_type, model_version, dataset_cutoff, "
                    "trained_at, status, artifact_path, is_active "
                    "FROM model_metrics WHERE is_active = TRUE ORDER BY id"
                )
            )
        ]

    for row in db_rows:
        if row["dataset_cutoff"] is not None:
            row["dataset_cutoff"] = row["dataset_cutoff"].isoformat()
        if row["trained_at"] is not None:
            row["trained_at"] = row["trained_at"].isoformat()

    comparison = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "models": [
            {
                "task": "Customer Segmentation",
                "model_name": seg["model_name"],
                "best_model": seg["model_type"],
                "dataset_used": f"Delivered customer RFM from omni_commerce_db ({seg['customers_clustered']:,} unique customers)",
                "train_test_periods": f"Full observed delivered history up to {seg['reference_date']}",
                "key_metrics": seg["best_metrics"],
                "artifact_path": seg["artifact_path"],
                "limitations": [
                    "~97% of Olist customers have frequency=1, concentrating repeat-buyer variance into a small 3% cluster.",
                    "Static snapshot segments do not incorporate marketing channel or post-purchase return data.",
                ],
            },
            {
                "task": "Sales Forecasting",
                "model_name": fcst["model_name"],
                "best_model": fcst["best_model"],
                "dataset_used": f"Daily completed-order payment revenue ({fcst['series_range']['total_days']} days)",
                "train_test_periods": (
                    f"Train: {fcst['series_range']['train_period']} | "
                    f"Val: {fcst['series_range']['val_period']} | "
                    f"Test: {fcst['series_range']['test_period']}"
                ),
                "key_metrics": fcst["best_test_metrics"],
                "artifact_path": fcst["artifact_path"],
                "limitations": [
                    "Recursive multi-step forecasts accumulate variance as horizon increases.",
                    "No exogenous promotion/campaign regressors (e.g., Black Friday spikes) are included.",
                ],
            },
            {
                "task": "Customer Inactivity Risk Prediction",
                "model_name": inact["model_name"],
                "best_model": inact["best_model"],
                "dataset_used": f"Eligible historical customers ({inact['window_definition']['eligible_customers']:,} customers with >=30d pre-cutoff history)",
                "train_test_periods": (
                    f"Features <= {inact['window_definition']['observation_cutoff']} | "
                    f"Target Window: {inact['window_definition']['future_prediction_window']} | "
                    f"Train={inact['train_rows']:,}, Test={inact['test_rows']:,} (75/25 stratified)"
                ),
                "key_metrics": {
                    "roc_auc": inact["best_test_metrics"]["roc_auc"],
                    "balanced_accuracy": inact["best_test_metrics"]["balanced_accuracy"],
                    "macro_f1": inact["best_test_metrics"]["macro_f1"],
                    "f1_inactive_1": inact["best_test_metrics"]["f1_inactive_1"],
                    "recall_returning_0": inact["best_test_metrics"]["recall_returning_0"],
                },
                "artifact_path": inact["artifact_path"],
                "limitations": [
                    "Models historical purchasing inactivity proxy, NOT verified subscription churn.",
                    "Severe class imbalance (~98.89% single-period inactivity) constrains minority-class precision.",
                ],
            },
        ],
        "active_db_records": db_rows,
    }

    (report_dir / "model_comparison_summary.json").write_text(json.dumps(comparison, indent=2), encoding="utf-8")
    (report_dir / "model_comparison_report.md").write_text(_render_comparison_md(comparison), encoding="utf-8")
    return comparison


def _render_comparison_md(comp: dict[str, Any]) -> str:
    lines = [
        "# Central Machine Learning Model Comparison Report",
        "",
        f"- **Generated (UTC):** {comp['generated_at_utc']}",
        f"- **Active Models Registered in PostgreSQL (`model_metrics`):** {len(comp['active_db_records'])}",
        "",
        "## 1. Summary Comparison Across All Three ML Tasks",
        "",
        "| Task | Best Model | Dataset Used | Train / Test Period | Key Metrics | Saved Artifact |",
        "|---|---|---|---|---|---|",
    ]
    for m in comp["models"]:
        metrics_str = ", ".join(f"{k}={v}" for k, v in m["key_metrics"].items())
        lines.append(
            f"| {m['task']} | `{m['best_model']}` | {m['dataset_used']} | {m['train_test_periods']} | "
            f"`{metrics_str}` | `{m['artifact_path']}` |"
        )

    lines.extend(["", "## 2. Model Limitations & Operational Guidance", ""])
    for m in comp["models"]:
        lines.append(f"### {m['task']} (`{m['best_model']}`)")
        for lim in m["limitations"]:
            lines.append(f"- {lim}")
        lines.append("")

    lines.extend(
        [
            "## 3. PostgreSQL `model_metrics` Registry Verification",
            "",
            "| ID | Model Name | Model Type | Version | Status | Artifact Path | Active |",
            "|---:|---|---|---|---|---|---|",
        ]
    )
    for row in comp["active_db_records"]:
        lines.append(
            f"| {row['id']} | `{row['model_name']}` | `{row['model_type']}` | `{row['model_version']}` | "
            f"`{row['status']}` | `{row['artifact_path']}` | `{row['is_active']}` |"
        )

    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    settings = get_settings()
    out = generate_model_comparison_report(report_dir=settings.reports_dir)
    print(f"Model comparison report generated | Active DB models={len(out['active_db_records'])}")
