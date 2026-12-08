"""Phase 5 Part 4: Leakage-free Customer Inactivity Risk Prediction backed by PostgreSQL."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    balanced_accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import PROJECT_ROOT, get_settings  # noqa: E402
from app.database import engine  # noqa: E402

CUTOFF_TIMESTAMP = "2018-02-28T23:59:59Z"
MIN_HISTORY_FIRST_PURCHASE = "2018-01-29T23:59:59Z"  # >= 30 days prior to cutoff

NUMERIC_FEATURES: list[str] = [
    "recency_at_cutoff_days",
    "tenure_days",
    "past_order_count",
    "past_total_spend",
    "past_avg_order_value",
    "past_total_items",
    "past_distinct_categories",
    "past_avg_review_score",
    "has_review_history",
    "past_late_delivery_rate",
    "past_avg_delivery_days",
    "past_credit_card_share",
    "past_max_installments",
]
CATEGORICAL_FEATURES: list[str] = ["customer_state"]


def build_inactivity_dataset(
    sa_engine=engine,
    cutoff_ts: str = CUTOFF_TIMESTAMP,
    min_history_ts: str = MIN_HISTORY_FIRST_PURCHASE,
) -> pd.DataFrame:
    """Construct a leakage-free customer dataset using strict cutoff and future windows."""
    with sa_engine.connect() as conn:
        df = pd.read_sql(
            text("""
                WITH delivered_orders AS (
                    SELECT o.order_id,
                           c.customer_unique_id,
                           c.customer_state,
                           o.order_purchase_timestamp,
                           o.order_delivered_customer_date,
                           o.order_estimated_delivery_date
                    FROM orders o
                    JOIN customers c ON o.customer_id = c.customer_id
                    WHERE o.order_status = 'delivered'
                ),
                order_pay AS (
                    SELECT order_id,
                           SUM(payment_value)::float AS order_payment,
                           SUM(CASE WHEN payment_type = 'credit_card' THEN payment_value ELSE 0 END)::float AS cc_payment,
                           MAX(payment_installments)::int AS max_installments
                    FROM payments
                    GROUP BY order_id
                ),
                order_item_stats AS (
                    SELECT oi.order_id,
                           COUNT(*)::int AS item_count,
                           ARRAY_AGG(DISTINCT COALESCE(p.product_category_name, 'uncategorized')) AS categories
                    FROM order_items oi
                    JOIN products p ON oi.product_id = p.product_id
                    GROUP BY oi.order_id
                ),
                order_rev AS (
                    SELECT order_id, AVG(review_score)::float AS avg_review_score
                    FROM reviews
                    GROUP BY order_id
                ),
                past_features AS (
                    SELECT d.customer_unique_id,
                           MAX(d.customer_state) AS customer_state,
                           MIN(d.order_purchase_timestamp) AS first_purchase_ts,
                           MAX(d.order_purchase_timestamp) AS last_purchase_ts,
                           COUNT(DISTINCT d.order_id)::int AS past_order_count,
                           COALESCE(SUM(op.order_payment), 0.0)::float AS past_total_spend,
                           COALESCE(AVG(op.order_payment), 0.0)::float AS past_avg_order_value,
                           COALESCE(SUM(ois.item_count), 0)::int AS past_total_items,
                           COUNT(DISTINCT cat.cat_name)::int AS past_distinct_categories,
                           AVG(orv.avg_review_score)::float AS past_avg_review_score,
                           CASE WHEN COUNT(orv.avg_review_score) > 0 THEN 1 ELSE 0 END AS has_review_history,
                           COALESCE(AVG(
                               CASE WHEN d.order_delivered_customer_date IS NOT NULL
                                    AND d.order_delivered_customer_date <= :cutoff_ts
                               THEN CASE WHEN d.order_delivered_customer_date > d.order_estimated_delivery_date THEN 1.0 ELSE 0.0 END
                               END
                           ), 0.0)::float AS past_late_delivery_rate,
                           AVG(
                               CASE WHEN d.order_delivered_customer_date IS NOT NULL
                                    AND d.order_delivered_customer_date <= :cutoff_ts
                               THEN EXTRACT(EPOCH FROM (d.order_delivered_customer_date - d.order_purchase_timestamp)) / 86400.0
                               END
                           )::float AS past_avg_delivery_days,
                           CASE WHEN COALESCE(SUM(op.order_payment), 0.0) > 0
                                THEN COALESCE(SUM(op.cc_payment), 0.0) / SUM(op.order_payment)
                                ELSE 0.0
                           END::float AS past_credit_card_share,
                           COALESCE(MAX(op.max_installments), 1)::int AS past_max_installments
                    FROM delivered_orders d
                    LEFT JOIN order_pay op ON d.order_id = op.order_id
                    LEFT JOIN order_item_stats ois ON d.order_id = ois.order_id
                    LEFT JOIN LATERAL unnest(ois.categories) AS cat(cat_name) ON TRUE
                    LEFT JOIN order_rev orv ON d.order_id = orv.order_id
                    WHERE d.order_purchase_timestamp <= :cutoff_ts
                    GROUP BY d.customer_unique_id
                    HAVING MIN(d.order_purchase_timestamp) <= :min_history_ts
                ),
                future_activity AS (
                    SELECT DISTINCT d.customer_unique_id, 1 AS returned_future
                    FROM delivered_orders d
                    WHERE d.order_purchase_timestamp > :cutoff_ts
                )
                SELECT pf.*,
                       EXTRACT(EPOCH FROM (CAST(:cutoff_ts AS timestamptz) - pf.last_purchase_ts)) / 86400.0 AS recency_at_cutoff_days,
                       EXTRACT(EPOCH FROM (CAST(:cutoff_ts AS timestamptz) - pf.first_purchase_ts)) / 86400.0 AS tenure_days,
                       CASE WHEN fa.returned_future = 1 THEN 0 ELSE 1 END AS is_inactive_future
                FROM past_features pf
                LEFT JOIN future_activity fa ON pf.customer_unique_id = fa.customer_unique_id
                ORDER BY pf.customer_unique_id
            """),
            conn,
            params={"cutoff_ts": cutoff_ts, "min_history_ts": min_history_ts},
        )
    return df


def _make_preprocessor() -> ColumnTransformer:
    num_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    cat_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", num_pipe, NUMERIC_FEATURES),
            ("cat", cat_pipe, CATEGORICAL_FEATURES),
        ]
    )


def _evaluate_classifier(y_true: np.ndarray, y_pred: np.ndarray, y_prob: np.ndarray) -> dict[str, Any]:
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    # Labels: 0 = Returned in future window, 1 = Inactive in future window
    return {
        "precision_inactive_1": round(float(precision_score(y_true, y_pred, pos_label=1, zero_division=0)), 4),
        "recall_inactive_1": round(float(recall_score(y_true, y_pred, pos_label=1, zero_division=0)), 4),
        "f1_inactive_1": round(float(f1_score(y_true, y_pred, pos_label=1, zero_division=0)), 4),
        "precision_returning_0": round(float(precision_score(y_true, y_pred, pos_label=0, zero_division=0)), 4),
        "recall_returning_0": round(float(recall_score(y_true, y_pred, pos_label=0, zero_division=0)), 4),
        "f1_returning_0": round(float(f1_score(y_true, y_pred, pos_label=0, zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "balanced_accuracy": round(float(balanced_accuracy_score(y_true, y_pred)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_prob)), 4),
        "confusion_matrix_labels": ["Returned (0)", "Inactive (1)"],
        "confusion_matrix": cm.tolist(),
    }


def predict_inactivity_risk(features_df: pd.DataFrame, model_bundle: dict[str, Any]) -> pd.DataFrame:
    """Score customer inactivity risk using a saved preprocessing + classifier pipeline."""
    cols = model_bundle["feature_columns"]
    probs = model_bundle["pipeline"].predict_proba(features_df[cols])[:, 1]
    preds = (probs >= 0.5).astype(int)
    out = pd.DataFrame(
        {
            "customer_unique_id": features_df["customer_unique_id"].values if "customer_unique_id" in features_df else np.arange(len(features_df)),
            "inactivity_risk_score": np.round(probs, 4),
            "predicted_inactive": preds,
            "risk_tier": pd.cut(
                probs,
                bins=[-0.01, 0.45, 0.70, 1.01],
                labels=["Low Risk (Higher Return Propensity)", "Moderate Inactivity Risk", "High Inactivity Risk"],
            ).astype(str),
        }
    )
    return out


def train_inactivity_model(
    models_dir: Path,
    report_dir: Path,
    sa_engine=engine,
    record_to_db: bool = True,
) -> dict[str, Any]:
    """Train, compare, and evaluate historical customer inactivity prediction models."""
    models_dir.mkdir(parents=True, exist_ok=True)
    viz_dir = report_dir / "visualizations" / "inactivity"
    viz_dir.mkdir(parents=True, exist_ok=True)

    df = build_inactivity_dataset(sa_engine=sa_engine)
    feature_cols = NUMERIC_FEATURES + CATEGORICAL_FEATURES
    X = df[feature_cols]
    y = df["is_inactive_future"].to_numpy()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, stratify=y, random_state=42
    )

    candidates: dict[str, Any] = {
        "Majority Baseline (DummyClassifier)": Pipeline(
            steps=[("prep", _make_preprocessor()), ("clf", DummyClassifier(strategy="most_frequent"))]
        ),
        "Logistic Regression (Balanced)": Pipeline(
            steps=[
                ("prep", _make_preprocessor()),
                ("clf", LogisticRegression(class_weight="balanced", max_iter=1000, random_state=42)),
            ]
        ),
        "Random Forest (Balanced Subsample)": Pipeline(
            steps=[
                ("prep", _make_preprocessor()),
                (
                    "clf",
                    RandomForestClassifier(
                        n_estimators=250,
                        max_depth=8,
                        min_samples_leaf=15,
                        class_weight="balanced_subsample",
                        random_state=42,
                        n_jobs=-1,
                    ),
                ),
            ]
        ),
    }

    comparisons: list[dict[str, Any]] = []
    roc_curves: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    fitted_pipes: dict[str, Pipeline] = {}

    for name, pipe in candidates.items():
        pipe.fit(X_train, y_train)
        fitted_pipes[name] = pipe
        y_pred = pipe.predict(X_test)
        y_prob = pipe.predict_proba(X_test)[:, 1]
        metrics = _evaluate_classifier(y_test, y_pred, y_prob)
        comparisons.append({"model": name, "metrics": metrics})
        fpr, tpr, _ = roc_curve(y_test, y_prob)
        roc_curves[name] = (fpr, tpr)

    # Select best non-dummy model by ROC-AUC
    non_dummy = [c for c in comparisons if "DummyClassifier" not in c["model"]]
    best_entry = max(non_dummy, key=lambda c: c["metrics"]["roc_auc"])
    best_name = best_entry["model"]
    best_pipe = fitted_pipes[best_name]

    # Extract feature importances / standardized coefficients
    prep = best_pipe.named_steps["prep"]
    clf = best_pipe.named_steps["clf"]
    transformed_names = list(prep.get_feature_names_out())
    if hasattr(clf, "feature_importances_"):
        importances = clf.feature_importances_
    elif hasattr(clf, "coef_"):
        importances = np.abs(clf.coef_[0])
    else:
        importances = np.zeros(len(transformed_names))

    feat_imp_df = (
        pd.DataFrame({"feature": transformed_names, "importance": importances})
        .sort_values("importance", ascending=False)
        .head(15)
        .reset_index(drop=True)
    )

    # Score full eligible cohort to summarize risk distribution
    scored_df = predict_inactivity_risk(
        df,
        {"feature_columns": feature_cols, "pipeline": best_pipe},
    )
    risk_dist = scored_df["risk_tier"].value_counts().reset_index()
    risk_dist.columns = ["risk_tier", "customer_count"]

    artifact_path = models_dir / "customer_inactivity.joblib"
    bundle = {
        "model_name": "customer_inactivity_risk_classifier",
        "model_type": best_name,
        "model_version": "1.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "observation_cutoff": CUTOFF_TIMESTAMP,
        "min_history_cutoff": MIN_HISTORY_FIRST_PURCHASE,
        "feature_columns": feature_cols,
        "pipeline": best_pipe,
        "test_metrics": best_entry["metrics"],
    }
    joblib.dump(bundle, artifact_path)

    # Visualizations: ROC Curve, Confusion Matrix, Feature Importance
    fig_roc = go.Figure()
    for name, (fpr, tpr) in roc_curves.items():
        auc_val = next(c["metrics"]["roc_auc"] for c in comparisons if c["model"] == name)
        fig_roc.add_trace(go.Scatter(x=fpr, y=tpr, mode="lines", name=f"{name} (AUC={auc_val:.3f})"))
    fig_roc.add_trace(go.Scatter(x=[0, 1], y=[0, 1], mode="lines", line=dict(dash="dash", color="#94a3b8"), name="Random (0.500)"))
    fig_roc.update_layout(title="Historical Inactivity Risk: ROC Curve Comparison", xaxis_title="False Positive Rate", yaxis_title="True Positive Rate")
    fig_roc.write_html(str(viz_dir / "roc_curve_comparison.html"), include_plotlyjs="cdn")

    plt.figure(figsize=(6.5, 5))
    for name, (fpr, tpr) in roc_curves.items():
        auc_val = next(c["metrics"]["roc_auc"] for c in comparisons if c["model"] == name)
        plt.plot(fpr, tpr, linewidth=2, label=f"{name} (AUC={auc_val:.3f})")
    plt.plot([0, 1], [0, 1], linestyle="--", color="#94a3b8")
    plt.xlabel("False Positive Rate")
    plt.ylabel("True Positive Rate")
    plt.title("Inactivity Risk ROC Curves (Test Set)")
    plt.legend(fontsize=8)
    plt.grid(alpha=0.25)
    plt.tight_layout()
    plt.savefig(viz_dir / "roc_curve_comparison.png", dpi=150)
    plt.close()

    # Confusion matrix plot for best model
    cm = np.array(best_entry["metrics"]["confusion_matrix"])
    fig_cm = px.imshow(
        cm,
        x=["Pred: Returned (0)", "Pred: Inactive (1)"],
        y=["Actual: Returned (0)", "Actual: Inactive (1)"],
        text_auto=True,
        color_continuous_scale="Blues",
        title=f"Confusion Matrix — {best_name} (Test Set)",
    )
    fig_cm.write_html(str(viz_dir / "confusion_matrix.html"), include_plotlyjs="cdn")

    # Feature importance plot
    top_fi = feat_imp_df.sort_values("importance")
    fig_fi = px.bar(
        top_fi,
        x="importance",
        y="feature",
        orientation="h",
        title=f"Top 15 Feature Importances — {best_name}",
    )
    fig_fi.write_html(str(viz_dir / "feature_importance.html"), include_plotlyjs="cdn")

    plt.figure(figsize=(9, 5))
    plt.barh(top_fi["feature"], top_fi["importance"], color="#2563eb")
    plt.xlabel("Importance / |Coefficient|")
    plt.title(f"Top Drivers of Historical Inactivity Prediction ({best_name})")
    plt.tight_layout()
    plt.savefig(viz_dir / "feature_importance.png", dpi=150)
    plt.close()

    inactive_count = int((y == 1).sum())
    returned_count = int((y == 0).sum())
    result = {
        "model_name": bundle["model_name"],
        "model_type": best_name,
        "model_version": bundle["model_version"],
        "trained_at": bundle["trained_at"],
        "window_definition": {
            "observation_cutoff": CUTOFF_TIMESTAMP,
            "min_history_first_purchase_before": MIN_HISTORY_FIRST_PURCHASE,
            "future_prediction_window": "2018-03-01 to 2018-08-29 (~182 days)",
            "eligible_customers": int(len(df)),
            "inactive_future_1_count": inactive_count,
            "returned_future_0_count": returned_count,
            "inactive_rate_pct": round(inactive_count / len(df) * 100.0, 2),
        },
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "model_comparisons": comparisons,
        "best_model": best_name,
        "best_test_metrics": best_entry["metrics"],
        "top_features": feat_imp_df.round(4).to_dict("records"),
        "risk_tier_distribution": risk_dist.to_dict("records"),
        "artifact_path": str(artifact_path.relative_to(PROJECT_ROOT)),
    }

    if record_to_db:
        _record_inactivity_metrics_in_db(result, sa_engine=sa_engine)

    (report_dir / "inactivity_prediction_summary.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    (report_dir / "inactivity_prediction_report.md").write_text(_render_inactivity_md(result), encoding="utf-8")
    return result


def _record_inactivity_metrics_in_db(result: dict[str, Any], sa_engine=engine) -> None:
    with sa_engine.begin() as conn:
        conn.execute(
            text("UPDATE model_metrics SET is_active = FALSE WHERE model_name = :mname"),
            {"mname": result["model_name"]},
        )
        conn.execute(
            text("""
                INSERT INTO model_metrics (
                    model_name, model_type, model_version, dataset_cutoff,
                    trained_at, status, artifact_path, metrics_json, parameters_json, is_active
                ) VALUES (
                    :model_name, :model_type, :model_version, :dataset_cutoff,
                    :trained_at, :status, :artifact_path, :metrics_json, :parameters_json, TRUE
                )
            """),
            {
                "model_name": result["model_name"],
                "model_type": result["model_type"],
                "model_version": result["model_version"],
                "dataset_cutoff": result["window_definition"]["observation_cutoff"],
                "trained_at": result["trained_at"],
                "status": "trained",
                "artifact_path": result["artifact_path"],
                "metrics_json": json.dumps(result["best_test_metrics"]),
                "parameters_json": json.dumps(
                    {
                        "window_definition": result["window_definition"],
                        "comparisons": result["model_comparisons"],
                    }
                ),
            },
        )


def _render_inactivity_md(res: dict[str, Any]) -> str:
    w = res["window_definition"]
    bm = res["best_test_metrics"]
    lines = [
        "# Customer Inactivity Risk Prediction Report",
        "",
        "> **Important Scope Note:** The Olist dataset has no verified subscription cancellation or churn labels. This model predicts a **historical purchasing inactivity proxy** (whether a customer with prior history placed zero delivered orders in a subsequent 6-month window), NOT confirmed customer churn.",
        "",
        f"- **Trained At (UTC):** {res['trained_at']}",
        f"- **Selected Model (by Test ROC-AUC):** `{res['best_model']}`",
        f"- **Saved Artifact:** `{res['artifact_path']}`",
        "",
        "## 1. Leakage-Free Window & Target Construction",
        "",
        f"- **Observation Cutoff (`T_cutoff`):** `{w['observation_cutoff']}` (all features computed strictly from orders on or before this timestamp).",
        f"- **Minimum History Exclusion:** Excluded customers whose first delivered order occurred after `{w['min_history_first_purchase_before']}` (< 30 days observation history).",
        f"- **Future Prediction Window:** `{w['future_prediction_window']}`.",
        f"- **Eligible Cohort:** `{w['eligible_customers']:,}` customers (`{w['inactive_future_1_count']:,}` inactive [`{w['inactive_rate_pct']}%`] vs `{w['returned_future_0_count']:,}` returning [`{100.0 - w['inactive_rate_pct']:.2f}%`]).",
        f"- **Train / Test Split:** `{res['train_rows']:,}` train / `{res['test_rows']:,}` test (75/25 stratified).",
        "",
        "## 2. Model Comparison (Held-Out Test Set)",
        "",
        "| Model | ROC-AUC | Balanced Acc | Macro F1 | Inactive (1) Prec / Rec / F1 | Returning (0) Prec / Rec / F1 |",
        "|---|---:|---:|---:|---|---|",
    ]
    for c in res["model_comparisons"]:
        m = c["metrics"]
        lines.append(
            f"| {c['model']} | {m['roc_auc']:.4f} | {m['balanced_accuracy']:.4f} | {m['macro_f1']:.4f} | "
            f"{m['precision_inactive_1']:.3f} / {m['recall_inactive_1']:.3f} / {m['f1_inactive_1']:.3f} | "
            f"{m['precision_returning_0']:.3f} / {m['recall_returning_0']:.3f} / {m['f1_returning_0']:.3f} |"
        )

    cm = bm["confusion_matrix"]
    lines.extend(
        [
            "",
            f"### Best Model Confusion Matrix (`{res['best_model']}`)",
            "",
            "| Actual \\ Predicted | Pred: Returned (0) | Pred: Inactive (1) |",
            "|---|---:|---:|",
            f"| Actual: Returned (0) | {cm[0][0]:,} | {cm[0][1]:,} |",
            f"| Actual: Inactive (1) | {cm[1][0]:,} | {cm[1][1]:,} |",
            "",
            "## 3. Top Feature Drivers",
            "",
            "| Feature | Importance / |Weight| |",
            "|---|---:|",
        ]
    )
    for fi in res["top_features"][:10]:
        lines.append(f"| `{fi['feature']}` | {fi['importance']:.4f} |")

    lines.extend(
        [
            "",
            "## 4. Model Limitations",
            "",
            "- Severe natural class imbalance (~98.9% single-period inactivity) limits returning-class precision even with balanced class weights.",
            "- Predictions reflect historical repeat-purchase propensity within Olist's 2017–2018 catalog and should not be interpreted as guaranteed customer departure.",
        ]
    )
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    settings = get_settings()
    out = train_inactivity_model(
        models_dir=PROJECT_ROOT / "trained_models",
        report_dir=settings.reports_dir,
    )
    print(
        f"Inactivity model complete | Best={out['best_model']} | "
        f"ROC-AUC={out['best_test_metrics']['roc_auc']} | "
        f"BalancedAcc={out['best_test_metrics']['balanced_accuracy']}"
    )
