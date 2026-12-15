"""Phase 5 Part 2: Customer Segmentation (RFM + K-Means) backed by PostgreSQL."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import plotly.express as px
from sklearn.cluster import KMeans
from sklearn.metrics import calinski_harabasz_score, davies_bouldin_score, silhouette_score
from sklearn.preprocessing import StandardScaler
from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import PROJECT_ROOT, get_settings  # noqa: E402
from app.database import engine  # noqa: E402


def compute_rfm_dataframe(sa_engine=engine) -> tuple[pd.DataFrame, datetime]:
    """Compute customer_unique_id-level RFM features from delivered PostgreSQL orders."""
    with sa_engine.connect() as conn:
        df = pd.read_sql(
            text("""
                WITH order_pay AS (
                    SELECT order_id, SUM(payment_value)::float AS order_revenue
                    FROM payments
                    GROUP BY order_id
                )
                SELECT c.customer_unique_id,
                       MAX(o.order_purchase_timestamp) AS last_purchase_ts,
                       COUNT(DISTINCT o.order_id)::int AS frequency,
                       COALESCE(SUM(op.order_revenue), 0.0)::float AS monetary
                FROM orders o
                JOIN customers c ON o.customer_id = c.customer_id
                LEFT JOIN order_pay op ON o.order_id = op.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY c.customer_unique_id
            """),
            conn,
        )

    if df.empty:
        empty = df.copy()
        empty["last_purchase_ts"] = pd.to_datetime(empty["last_purchase_ts"], utc=True)
        empty["recency_days"] = pd.Series(dtype=float)
        empty["monetary"] = pd.Series(dtype=float)
        return empty, datetime.now(timezone.utc)

    df["last_purchase_ts"] = pd.to_datetime(df["last_purchase_ts"], utc=True)
    max_ts = df["last_purchase_ts"].max().to_pydatetime()
    reference_date = max_ts + timedelta(days=1)

    df["recency_days"] = (pd.Timestamp(reference_date) - df["last_purchase_ts"]).dt.total_seconds() / 86400.0
    df["recency_days"] = df["recency_days"].clip(lower=0.0).round(2)
    df["monetary"] = df["monetary"].clip(lower=0.0).round(2)
    return df, reference_date


def _prepare_rfm_features(
    rfm_df: pd.DataFrame,
    clip_bounds: dict[str, tuple[float, float]] | None = None,
) -> tuple[np.ndarray, dict[str, tuple[float, float]]]:
    """Clip extreme upper outliers and log1p-transform skewed F and M features."""
    work = rfm_df[["recency_days", "frequency", "monetary"]].copy()
    if clip_bounds is None:
        clip_bounds = {
            "recency_days": (0.0, float(work["recency_days"].quantile(0.995))),
            "frequency": (1.0, float(max(work["frequency"].quantile(0.995), 2.0))),
            "monetary": (0.0, float(work["monetary"].quantile(0.995))),
        }

    for col, (low, high) in clip_bounds.items():
        work[col] = work[col].clip(lower=low, upper=high)

    # Log1p stabilizes heavy right skew in frequency and monetary spend
    X = np.column_stack(
        [
            work["recency_days"].to_numpy(dtype=float),
            np.log1p(work["frequency"].to_numpy(dtype=float)),
            np.log1p(work["monetary"].to_numpy(dtype=float)),
        ]
    )
    return X, clip_bounds


def _assign_segment_labels(summary_df: pd.DataFrame) -> dict[int, str]:
    """Assign transparent business labels to K-Means clusters based on actual RFM profiles."""
    med_r = float(summary_df["mean_recency_days"].median())
    med_m = float(summary_df["mean_monetary"].median())

    labels: dict[int, str] = {}
    used_names: set[str] = set()

    # Order clusters cleanly by descending repeat rate & monetary, ascending recency
    ranked = summary_df.sort_values(
        by=["repeat_customer_pct", "mean_monetary", "mean_recency_days"],
        ascending=[False, False, True],
    )

    for _, row in ranked.iterrows():
        cid = int(row["cluster_id"])
        r = float(row["mean_recency_days"])
        m = float(row["mean_monetary"])
        rep_pct = float(row["repeat_customer_pct"])

        if rep_pct >= 50.0 and "Loyal Repeat Buyers" not in used_names:
            name = "Loyal Repeat Buyers"
        elif m >= med_m and r <= med_r and "High-Value Recent Buyers" not in used_names:
            name = "High-Value Recent Buyers"
        elif m >= med_m and r > med_r and "High-Spend Dormant Buyers" not in used_names:
            name = "High-Spend Dormant Buyers"
        elif r <= med_r and "Recent Standard Buyers" not in used_names:
            name = "Recent Standard Buyers"
        elif r > med_r and "At-Risk / Dormant Low-Spend" not in used_names:
            name = "At-Risk / Dormant Low-Spend"
        else:
            name = f"Segment {cid}"
        labels[cid] = name
        used_names.add(name)

    return labels


def predict_customer_segment(rfm_records: pd.DataFrame, model_bundle: dict[str, Any]) -> pd.DataFrame:
    """Predict segment IDs and labels for new/existing customer RFM rows using a saved bundle."""
    if rfm_records.empty:
        out = rfm_records.copy()
        out["cluster_id"] = pd.Series(dtype=int)
        out["segment_label"] = pd.Series(dtype=str)
        return out
    X_raw, _ = _prepare_rfm_features(rfm_records, clip_bounds=model_bundle["clip_bounds"])
    X_scaled = model_bundle["scaler"].transform(X_raw)
    cluster_ids = model_bundle["kmeans"].predict(X_scaled)
    out = rfm_records.copy()
    out["cluster_id"] = cluster_ids
    out["segment_label"] = [model_bundle["cluster_labels"][int(c)] for c in cluster_ids]
    return out


def train_customer_segmentation(
    models_dir: Path,
    report_dir: Path,
    sa_engine=engine,
    record_to_db: bool = True,
) -> dict[str, Any]:
    """Train and evaluate RFM + K-Means clustering, save artifact and visualizations."""
    models_dir.mkdir(parents=True, exist_ok=True)
    viz_dir = report_dir / "visualizations" / "segmentation"
    viz_dir.mkdir(parents=True, exist_ok=True)

    rfm_df, reference_date = compute_rfm_dataframe(sa_engine=sa_engine)
    X_raw, clip_bounds = _prepare_rfm_features(rfm_df)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X_raw)

    # Evaluate k = 3..6 using Inertia, Silhouette (15k deterministic sample), Calinski-Harabasz, Davies-Bouldin
    k_evaluations: list[dict[str, Any]] = []
    fitted_models: dict[int, KMeans] = {}
    for k in range(3, 7):
        km = KMeans(n_clusters=k, n_init=20, random_state=42)
        labels = km.fit_predict(X_scaled)
        sil = float(silhouette_score(X_scaled, labels, sample_size=min(15000, len(X_scaled)), random_state=42))
        ch = float(calinski_harabasz_score(X_scaled, labels))
        db = float(davies_bouldin_score(X_scaled, labels))
        fitted_models[k] = km
        k_evaluations.append(
            {
                "k": k,
                "inertia": round(float(km.inertia_), 2),
                "silhouette_score": round(sil, 4),
                "calinski_harabasz_score": round(ch, 2),
                "davies_bouldin_score": round(db, 4),
            }
        )

    # Select k >= 4 with highest silhouette score to ensure granular customer segments
    candidates = [e for e in k_evaluations if e["k"] >= 4]
    best_eval = max(candidates, key=lambda x: x["silhouette_score"])
    best_k = int(best_eval["k"])
    best_km = fitted_models[best_k]

    rfm_df["cluster_id"] = best_km.predict(X_scaled)

    cluster_summary = (
        rfm_df.groupby("cluster_id", as_index=False)
        .agg(
            customer_count=("customer_unique_id", "count"),
            mean_recency_days=("recency_days", "mean"),
            median_recency_days=("recency_days", "median"),
            mean_frequency=("frequency", "mean"),
            repeat_customer_pct=("frequency", lambda s: float((s > 1).mean() * 100.0)),
            mean_monetary=("monetary", "mean"),
            median_monetary=("monetary", "median"),
            total_revenue=("monetary", "sum"),
        )
    )
    total_rev = float(cluster_summary["total_revenue"].sum())
    total_cust = int(cluster_summary["customer_count"].sum())
    cluster_summary["revenue_share_pct"] = (cluster_summary["total_revenue"] / total_rev * 100.0).round(2)
    cluster_summary["customer_share_pct"] = (cluster_summary["customer_count"] / total_cust * 100.0).round(2)

    cluster_labels = _assign_segment_labels(cluster_summary)
    cluster_summary["segment_label"] = cluster_summary["cluster_id"].map(cluster_labels)
    rfm_df["segment_label"] = rfm_df["cluster_id"].map(cluster_labels)

    cluster_summary = cluster_summary.sort_values("total_revenue", ascending=False).reset_index(drop=True)

    artifact_path = models_dir / "customer_segmentation.joblib"
    bundle = {
        "model_name": "customer_segmentation_rfm_kmeans",
        "model_version": "1.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "reference_date": reference_date.isoformat(),
        "feature_names": ["recency_days", "log1p_frequency", "log1p_monetary"],
        "clip_bounds": clip_bounds,
        "scaler": scaler,
        "kmeans": best_km,
        "optimal_k": best_k,
        "cluster_labels": cluster_labels,
        "metrics": best_eval,
    }
    joblib.dump(bundle, artifact_path)

    # Visualizations
    eval_df = pd.DataFrame(k_evaluations)
    fig_eval = px.line(
        eval_df,
        x="k",
        y="silhouette_score",
        markers=True,
        title="K-Means Cluster Selection: Silhouette Score vs Number of Clusters (k)",
        labels={"k": "Number of Clusters (k)", "silhouette_score": "Silhouette Score"},
    )
    fig_eval.write_html(str(viz_dir / "silhouette_elbow_selection.html"), include_plotlyjs="cdn")

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11, 4.2))
    ax1.plot(eval_df["k"], eval_df["inertia"] / 1e3, marker="o", color="#2563eb")
    ax1.set_title("Elbow Method (Inertia)")
    ax1.set_xlabel("k")
    ax1.set_ylabel("Inertia (x1,000)")
    ax1.grid(alpha=0.25)

    ax2.plot(eval_df["k"], eval_df["silhouette_score"], marker="o", color="#059669")
    ax2.set_title("Silhouette Score by k")
    ax2.set_xlabel("k")
    ax2.set_ylabel("Silhouette Score")
    ax2.grid(alpha=0.25)
    plt.tight_layout()
    plt.savefig(viz_dir / "silhouette_elbow_selection.png", dpi=150)
    plt.close()

    # Segment Revenue vs Customer Share
    fig_seg = px.bar(
        cluster_summary,
        x="segment_label",
        y=["customer_share_pct", "revenue_share_pct"],
        barmode="group",
        title="Customer Segments: Share of Customers vs Share of Revenue (%)",
        labels={"segment_label": "Segment", "value": "Percentage (%)"},
    )
    fig_seg.write_html(str(viz_dir / "segment_customer_vs_revenue_share.html"), include_plotlyjs="cdn")

    # RFM Scatter sample (6,000 points for crisp rendering)
    sample_rfm = rfm_df.sample(n=min(6000, len(rfm_df)), random_state=42)
    fig_scatter = px.scatter(
        sample_rfm,
        x="recency_days",
        y="monetary",
        color="segment_label",
        opacity=0.65,
        title="RFM Segmentation Scatter (Recency vs Monetary Spend, n=6,000 sample)",
        labels={"recency_days": "Recency (Days Since Last Order)", "monetary": "Total Spend (BRL)"},
    )
    fig_scatter.write_html(str(viz_dir / "rfm_recency_vs_monetary_scatter.html"), include_plotlyjs="cdn")

    plt.figure(figsize=(9, 5))
    for label, grp in sample_rfm.groupby("segment_label"):
        plt.scatter(grp["recency_days"], grp["monetary"].clip(upper=2000), s=10, alpha=0.45, label=label)
    plt.xlabel("Recency (Days)")
    plt.ylabel("Monetary Spend (BRL, capped at 2,000 for plot clarity)")
    plt.title("Customer Segments: Recency vs Monetary Spend")
    plt.legend(fontsize=8)
    plt.grid(alpha=0.2)
    plt.tight_layout()
    plt.savefig(viz_dir / "rfm_recency_vs_monetary_scatter.png", dpi=150)
    plt.close()

    # Segment Heatmap
    heatmap_cols = ["mean_recency_days", "mean_frequency", "mean_monetary"]
    heat_vals = cluster_summary.set_index("segment_label")[heatmap_cols]
    heat_norm = (heat_vals - heat_vals.min()) / (heat_vals.max() - heat_vals.min() + 1e-9)
    fig_heat = px.imshow(
        heat_norm,
        text_auto=".2f",
        aspect="auto",
        title="Normalized RFM Profile Heatmap by Customer Segment",
        color_continuous_scale="Blues",
    )
    fig_heat.write_html(str(viz_dir / "segment_rfm_heatmap.html"), include_plotlyjs="cdn")

    result = {
        "model_name": bundle["model_name"],
        "model_type": f"KMeans (k={best_k})",
        "model_version": bundle["model_version"],
        "trained_at": bundle["trained_at"],
        "reference_date": bundle["reference_date"],
        "customers_clustered": total_cust,
        "optimal_k": best_k,
        "k_evaluations": k_evaluations,
        "best_metrics": best_eval,
        "segment_profiles": cluster_summary.round(2).to_dict("records"),
        "artifact_path": str(artifact_path.relative_to(PROJECT_ROOT)),
    }

    if record_to_db:
        _record_segmentation_metrics_in_db(result, sa_engine=sa_engine)

    (report_dir / "customer_segmentation_summary.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    (report_dir / "customer_segmentation_report.md").write_text(_render_segmentation_md(result), encoding="utf-8")
    return result


def _record_segmentation_metrics_in_db(result: dict[str, Any], sa_engine=engine) -> None:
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
                "dataset_cutoff": result["reference_date"],
                "trained_at": result["trained_at"],
                "status": "trained",
                "artifact_path": result["artifact_path"],
                "metrics_json": json.dumps(result["best_metrics"]),
                "parameters_json": json.dumps({"optimal_k": result["optimal_k"], "k_evaluations": result["k_evaluations"]}),
            },
        )


def _render_segmentation_md(res: dict[str, Any]) -> str:
    m = res["best_metrics"]
    lines = [
        "# Customer Segmentation Report (RFM + K-Means)",
        "",
        f"- **Trained At (UTC):** {res['trained_at']}",
        f"- **Reference Date (Max Delivered Purchase + 1 Day):** {res['reference_date']}",
        f"- **Unique Delivered Customers Clustered:** {res['customers_clustered']:,}",
        f"- **Selected Model:** `{res['model_type']}`",
        f"- **Saved Artifact:** `{res['artifact_path']}`",
        "",
        "## 1. Feature Engineering & Preprocessing",
        "",
        "- **Recency (`recency_days`):** Days elapsed from each customer's most recent delivered purchase timestamp to the dataset reference date.",
        "- **Frequency (`frequency`):** Distinct delivered `order_id` count per `customer_unique_id`.",
        "- **Monetary (`monetary`):** Sum of order-level `payment_value` (BRL) across delivered orders per `customer_unique_id`.",
        "- **Outlier & Skew Handling:** Values are clipped at the 99.5th percentile for model fitting, `frequency` and `monetary` are `log1p`-transformed, and all 3 features are standardized with `StandardScaler`.",
        "",
        "## 2. Cluster Count Evaluation (k = 3..6)",
        "",
        "| k | Inertia | Silhouette Score (15k sample) | Calinski-Harabasz | Davies-Bouldin |",
        "|---:|---:|---:|---:|---:|",
    ]
    for ev in res["k_evaluations"]:
        lines.append(
            f"| {ev['k']} | {ev['inertia']:,.2f} | {ev['silhouette_score']:.4f} | "
            f"{ev['calinski_harabasz_score']:,.2f} | {ev['davies_bouldin_score']:.4f} |"
        )

    lines.extend(
        [
            "",
            f"Selected **k = {res['optimal_k']}** (Silhouette = `{m['silhouette_score']}`, Davies-Bouldin = `{m['davies_bouldin_score']}`).",
            "",
            "## 3. Segment Business Profiles",
            "",
            "| Segment Label | Customers | Customer Share | Avg Recency (d) | Avg Frequency | Repeat % | Avg Monetary (BRL) | Total Revenue (BRL) | Revenue Share |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for seg in res["segment_profiles"]:
        lines.append(
            f"| {seg['segment_label']} | {int(seg['customer_count']):,} | {seg['customer_share_pct']}% | "
            f"{seg['mean_recency_days']:.1f} | {seg['mean_frequency']:.2f} | {seg['repeat_customer_pct']:.1f}% | "
            f"R$ {seg['mean_monetary']:,.2f} | R$ {seg['total_revenue']:,.2f} | {seg['revenue_share_pct']}% |"
        )

    lines.extend(
        [
            "",
            "## 4. Model Limitations",
            "",
            "- ~97% of Olist customers placed only 1 delivered order, so repeat-purchase variance is concentrated in a small ~3% segment.",
            "- Segments reflect historical purchasing within the 2016–2018 snapshot and do not account for external marketing campaigns or returns.",
        ]
    )
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    settings = get_settings()
    out = train_customer_segmentation(
        models_dir=PROJECT_ROOT / "trained_models",
        report_dir=settings.reports_dir,
    )
    print(
        f"Segmentation complete | k={out['optimal_k']} | "
        f"Silhouette={out['best_metrics']['silhouette_score']} | "
        f"Customers={out['customers_clustered']:,}"
    )
