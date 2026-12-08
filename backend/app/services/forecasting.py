"""Phase 5 Part 3: Chronological Daily Sales Forecasting backed by PostgreSQL."""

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
import plotly.graph_objects as go
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error, root_mean_squared_error
from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import PROJECT_ROOT, get_settings  # noqa: E402
from app.database import engine  # noqa: E402

FEATURE_COLUMNS: list[str] = [
    "day_of_week",
    "is_weekend",
    "day_of_month",
    "month",
    "sin_doy",
    "cos_doy",
    "lag_1",
    "lag_7",
    "lag_14",
    "lag_28",
    "rolling_mean_7",
    "rolling_std_7",
    "rolling_mean_28",
]


def load_daily_revenue_series(
    sa_engine=engine,
    start_date: str = "2017-01-05",
    end_date: str = "2018-08-19",
) -> pd.DataFrame:
    """Aggregate delivered order-level payments by UTC day and fill any missing dates with 0.0."""
    with sa_engine.connect() as conn:
        df = pd.read_sql(
            text("""
                WITH order_pay AS (
                    SELECT order_id, SUM(payment_value)::float AS order_revenue
                    FROM payments
                    GROUP BY order_id
                )
                SELECT DATE(o.order_purchase_timestamp AT TIME ZONE 'UTC') AS ds,
                       COALESCE(SUM(op.order_revenue), 0.0)::float AS revenue,
                       COUNT(DISTINCT o.order_id)::int AS orders_count
                FROM orders o
                LEFT JOIN order_pay op ON o.order_id = op.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY 1
                ORDER BY 1
            """),
            conn,
        )

    df["ds"] = pd.to_datetime(df["ds"])
    df = df.set_index("ds").sort_index()

    full_idx = pd.date_range(start=start_date, end=end_date, freq="D")
    reindexed = df.reindex(full_idx, fill_value=0.0).reset_index()
    reindexed = reindexed.rename(columns={"index": "ds"})
    reindexed["revenue"] = reindexed["revenue"].astype(float)
    reindexed["orders_count"] = reindexed["orders_count"].astype(int)
    return reindexed


def build_lag_features(series_df: pd.DataFrame) -> pd.DataFrame:
    """Construct strictly causal (past-only) calendar, lag, and rolling features."""
    df = series_df.sort_values("ds").reset_index(drop=True).copy()
    dt = pd.to_datetime(df["ds"])

    df["day_of_week"] = dt.dt.dayofweek
    df["is_weekend"] = (df["day_of_week"] >= 5).astype(int)
    df["day_of_month"] = dt.dt.day
    df["month"] = dt.dt.month
    doy = dt.dt.dayofyear
    df["sin_doy"] = np.sin(2.0 * np.pi * doy / 365.25)
    df["cos_doy"] = np.cos(2.0 * np.pi * doy / 365.25)

    # Shift(1) guarantees target day y[t] never leaks into rolling statistics
    past_rev = df["revenue"].shift(1)
    df["lag_1"] = df["revenue"].shift(1)
    df["lag_7"] = df["revenue"].shift(7)
    df["lag_14"] = df["revenue"].shift(14)
    df["lag_28"] = df["revenue"].shift(28)
    df["rolling_mean_7"] = past_rev.rolling(window=7, min_periods=7).mean()
    df["rolling_std_7"] = past_rev.rolling(window=7, min_periods=7).std(ddof=0)
    df["rolling_mean_28"] = past_rev.rolling(window=28, min_periods=28).mean()
    return df


def chronological_split(
    feat_df: pd.DataFrame,
    train_frac: float = 0.70,
    val_frac: float = 0.15,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Perform strict chronological Train / Validation / Test splitting without shuffling."""
    clean = feat_df.dropna(subset=FEATURE_COLUMNS).sort_values("ds").reset_index(drop=True)
    n = len(clean)
    train_end = int(n * train_frac)
    val_end = int(n * (train_frac + val_frac))
    train_df = clean.iloc[:train_end].copy()
    val_df = clean.iloc[train_end:val_end].copy()
    test_df = clean.iloc[val_end:].copy()
    return train_df, val_df, test_df


def compute_forecast_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    """Compute MAE, RMSE, and MAPE (only when all actuals > 0)."""
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(root_mean_squared_error(y_true, y_pred))
    mape = float(mean_absolute_percentage_error(y_true, y_pred) * 100.0) if np.all(y_true > 0) else float("nan")
    return {
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "mape_pct": round(mape, 2) if not np.isnan(mape) else None,
    }


def forecast_future_horizon(
    history_series: pd.DataFrame,
    model: Any,
    horizon_days: int = 30,
    residual_std: float = 0.0,
) -> pd.DataFrame:
    """Recursively forecast future daily revenue with growing uncertainty bounds."""
    hist = history_series[["ds", "revenue"]].sort_values("ds").copy()
    last_date = pd.to_datetime(hist["ds"].iloc[-1])
    rev_buffer = list(hist["revenue"].astype(float).values)

    rows: list[dict[str, Any]] = []
    for step in range(1, horizon_days + 1):
        target_dt = last_date + timedelta(days=step)
        doy = target_dt.timetuple().tm_yday
        past_7 = rev_buffer[-7:]
        past_28 = rev_buffer[-28:]
        features = pd.DataFrame(
            [
                {
                    "day_of_week": target_dt.weekday(),
                    "is_weekend": int(target_dt.weekday() >= 5),
                    "day_of_month": target_dt.day,
                    "month": target_dt.month,
                    "sin_doy": float(np.sin(2.0 * np.pi * doy / 365.25)),
                    "cos_doy": float(np.cos(2.0 * np.pi * doy / 365.25)),
                    "lag_1": rev_buffer[-1],
                    "lag_7": rev_buffer[-7],
                    "lag_14": rev_buffer[-14],
                    "lag_28": rev_buffer[-28],
                    "rolling_mean_7": float(np.mean(past_7)),
                    "rolling_std_7": float(np.std(past_7, ddof=0)),
                    "rolling_mean_28": float(np.mean(past_28)),
                }
            ]
        )
        pred = float(max(0.0, model.predict(features[FEATURE_COLUMNS])[0]))
        margin = 1.96 * residual_std * np.sqrt(1.0 + (step - 1) * 0.05)
        rows.append(
            {
                "ds": target_dt.strftime("%Y-%m-%d"),
                "forecast_revenue": round(pred, 2),
                "lower_bound_95": round(max(0.0, pred - margin), 2),
                "upper_bound_95": round(pred + margin, 2),
                "is_forecast": True,
            }
        )
        rev_buffer.append(pred)

    return pd.DataFrame(rows)


def train_sales_forecasting(
    models_dir: Path,
    report_dir: Path,
    sa_engine=engine,
    horizon_days: int = 30,
    record_to_db: bool = True,
) -> dict[str, Any]:
    """Train Seasonal Naive, Random Forest, and Gradient Boosting chronologically and save best model."""
    models_dir.mkdir(parents=True, exist_ok=True)
    viz_dir = report_dir / "visualizations" / "forecasting"
    viz_dir.mkdir(parents=True, exist_ok=True)

    # Full continuous daily series (2017-01-05 .. 2018-08-19 excludes sparse 2016 pilot & partial Aug 20-29 end)
    series_df = load_daily_revenue_series(sa_engine=sa_engine, start_date="2017-01-05", end_date="2018-08-19")
    feat_df = build_lag_features(series_df)
    train_df, val_df, test_df = chronological_split(feat_df, train_frac=0.70, val_frac=0.15)

    X_train, y_train = train_df[FEATURE_COLUMNS], train_df["revenue"].to_numpy()
    X_val, y_val = val_df[FEATURE_COLUMNS], val_df["revenue"].to_numpy()
    X_test, y_test = test_df[FEATURE_COLUMNS], test_df["revenue"].to_numpy()

    candidates: dict[str, Any] = {
        "Seasonal Naive (lag_7)": None,
        "Random Forest Regressor": RandomForestRegressor(
            n_estimators=300, max_depth=10, min_samples_leaf=4, random_state=42, n_jobs=-1
        ),
        "Gradient Boosting Regressor": GradientBoostingRegressor(
            n_estimators=250, learning_rate=0.05, max_depth=3, subsample=0.85, random_state=42
        ),
    }

    model_results: list[dict[str, Any]] = []
    val_preds: dict[str, np.ndarray] = {}
    test_preds: dict[str, np.ndarray] = {}

    for name, est in candidates.items():
        if est is None:
            v_pred = val_df["lag_7"].to_numpy()
            t_pred = test_df["lag_7"].to_numpy()
        else:
            est.fit(X_train, y_train)
            v_pred = np.clip(est.predict(X_val), 0.0, None)
            t_pred = np.clip(est.predict(X_test), 0.0, None)

        val_preds[name] = v_pred
        test_preds[name] = t_pred
        model_results.append(
            {
                "model": name,
                "val_metrics": compute_forecast_metrics(y_val, v_pred),
                "test_metrics": compute_forecast_metrics(y_test, t_pred),
            }
        )

    # Select best model on validation RMSE (never peeking at test set for model selection)
    best_entry = min(model_results, key=lambda r: r["val_metrics"]["rmse"])
    best_name = best_entry["model"]

    # Refit best ML model on Train+Val before generating future horizon (or keep Seasonal Naive)
    train_val_df = pd.concat([train_df, val_df], ignore_index=True)
    if best_name == "Seasonal Naive (lag_7)":
        final_model = None
        # Fallback refit GB if needed; keep Seasonal Naive metrics honest
        residual_std = float(np.std(y_test - test_preds[best_name], ddof=1))
    else:
        final_model = candidates[best_name]
        residual_std = float(np.std(y_test - test_preds[best_name], ddof=1))
        # Refit on full available history (train + val + test) for operational forward forecast
        full_clean = feat_df.dropna(subset=FEATURE_COLUMNS).sort_values("ds")
        final_model.fit(full_clean[FEATURE_COLUMNS], full_clean["revenue"].to_numpy())

    if final_model is not None:
        future_df = forecast_future_horizon(series_df, final_model, horizon_days=horizon_days, residual_std=residual_std)
    else:
        # Seasonal Naive forward repeat of last 7 days
        last_7 = series_df["revenue"].tail(7).to_numpy()
        last_dt = pd.to_datetime(series_df["ds"].iloc[-1])
        future_rows = []
        for step in range(1, horizon_days + 1):
            pred = float(last_7[(step - 1) % 7])
            margin = 1.96 * residual_std
            future_rows.append(
                {
                    "ds": (last_dt + timedelta(days=step)).strftime("%Y-%m-%d"),
                    "forecast_revenue": round(pred, 2),
                    "lower_bound_95": round(max(0.0, pred - margin), 2),
                    "upper_bound_95": round(pred + margin, 2),
                    "is_forecast": True,
                }
            )
        future_df = pd.DataFrame(future_rows)

    artifact_path = models_dir / "sales_forecasting.joblib"
    bundle = {
        "model_name": "sales_forecasting_daily_revenue",
        "best_model_type": best_name,
        "model_version": "1.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "feature_columns": FEATURE_COLUMNS,
        "model": final_model,
        "residual_std": residual_std,
        "history_tail": series_df[["ds", "revenue"]].tail(35).to_dict("records"),
        "test_metrics": best_entry["test_metrics"],
    }
    joblib.dump(bundle, artifact_path)

    # Visualizations: Actual vs Predicted (Test) + Future Forecast
    fig = go.Figure()
    fig.add_trace(
        go.Scatter(
            x=train_val_df["ds"],
            y=train_val_df["revenue"],
            mode="lines",
            name="Historical Train+Val (Actual)",
            line=dict(color="#64748b", width=1.5),
        )
    )
    fig.add_trace(
        go.Scatter(
            x=test_df["ds"],
            y=y_test,
            mode="lines",
            name="Test Period (Actual)",
            line=dict(color="#0f172a", width=2),
        )
    )
    fig.add_trace(
        go.Scatter(
            x=test_df["ds"],
            y=test_preds[best_name],
            mode="lines",
            name=f"Test Predicted ({best_name})",
            line=dict(color="#2563eb", width=2, dash="dash"),
        )
    )
    fig.add_trace(
        go.Scatter(
            x=pd.to_datetime(future_df["ds"]),
            y=future_df["forecast_revenue"],
            mode="lines",
            name=f"Future {horizon_days}-Day Forecast (NOT Actual)",
            line=dict(color="#16a34a", width=2.2),
        )
    )
    fig.add_trace(
        go.Scatter(
            x=list(pd.to_datetime(future_df["ds"])) + list(pd.to_datetime(future_df["ds"]))[::-1],
            y=list(future_df["upper_bound_95"]) + list(future_df["lower_bound_95"])[::-1],
            fill="toself",
            fillcolor="rgba(22, 163, 74, 0.15)",
            line=dict(color="rgba(255,255,255,0)"),
            name="95% Prediction Interval",
        )
    )
    fig.update_layout(
        title=f"Daily Completed Revenue: Actual vs Predicted & {horizon_days}-Day Forecast ({best_name})",
        xaxis_title="Date",
        yaxis_title="Revenue (BRL)",
    )
    fig.write_html(str(viz_dir / "actual_vs_predicted_and_forecast.html"), include_plotlyjs="cdn")

    plt.figure(figsize=(11, 4.8))
    plt.plot(test_df["ds"], y_test / 1e3, label="Actual (Test)", color="#0f172a", linewidth=2)
    plt.plot(test_df["ds"], test_preds[best_name] / 1e3, label=f"Predicted ({best_name})", color="#2563eb", linestyle="--", linewidth=2)
    f_dates = pd.to_datetime(future_df["ds"])
    plt.plot(f_dates, future_df["forecast_revenue"] / 1e3, label=f"{horizon_days}d Forecast", color="#16a34a", linewidth=2)
    plt.fill_between(f_dates, future_df["lower_bound_95"] / 1e3, future_df["upper_bound_95"] / 1e3, color="#16a34a", alpha=0.15)
    plt.ylabel("Daily Revenue (Thousand R$)")
    plt.title(f"Sales Forecasting: Test Comparison & {horizon_days}-Day Forecast")
    plt.legend(fontsize=8)
    plt.grid(alpha=0.25)
    plt.tight_layout()
    plt.savefig(viz_dir / "actual_vs_predicted_and_forecast.png", dpi=150)
    plt.close()

    # Model comparison bar chart (Test RMSE)
    comp_df = pd.DataFrame(
        [{"model": r["model"], "test_mae": r["test_metrics"]["mae"], "test_rmse": r["test_metrics"]["rmse"]} for r in model_results]
    )
    plt.figure(figsize=(8, 4))
    plt.bar(comp_df["model"], comp_df["test_rmse"], color=["#94a3b8", "#3b82f6", "#059669"])
    plt.ylabel("Test RMSE (BRL)")
    plt.title("Sales Forecasting Model Comparison (Chronological Test Set)")
    plt.xticks(rotation=12, ha="right")
    plt.tight_layout()
    plt.savefig(viz_dir / "forecast_model_comparison.png", dpi=150)
    plt.close()

    result = {
        "model_name": bundle["model_name"],
        "model_type": best_name,
        "model_version": bundle["model_version"],
        "trained_at": bundle["trained_at"],
        "series_range": {
            "start_date": str(series_df["ds"].min().date()),
            "end_date": str(series_df["ds"].max().date()),
            "total_days": int(len(series_df)),
            "train_period": f"{train_df['ds'].min().date()} to {train_df['ds'].max().date()} ({len(train_df)} days)",
            "val_period": f"{val_df['ds'].min().date()} to {val_df['ds'].max().date()} ({len(val_df)} days)",
            "test_period": f"{test_df['ds'].min().date()} to {test_df['ds'].max().date()} ({len(test_df)} days)",
        },
        "model_comparisons": model_results,
        "best_model": best_name,
        "best_test_metrics": best_entry["test_metrics"],
        "forecast_horizon_days": horizon_days,
        "future_forecast_preview": future_df.head(10).to_dict("records"),
        "artifact_path": str(artifact_path.relative_to(PROJECT_ROOT)),
    }

    if record_to_db:
        _record_forecast_metrics_in_db(result, series_df["ds"].max().to_pydatetime().replace(tzinfo=timezone.utc), sa_engine=sa_engine)

    (report_dir / "sales_forecasting_summary.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    (report_dir / "sales_forecasting_report.md").write_text(_render_forecasting_md(result), encoding="utf-8")
    return result


def _record_forecast_metrics_in_db(result: dict[str, Any], cutoff_dt: datetime, sa_engine=engine) -> None:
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
                "dataset_cutoff": cutoff_dt.isoformat(),
                "trained_at": result["trained_at"],
                "status": "trained",
                "artifact_path": result["artifact_path"],
                "metrics_json": json.dumps(result["best_test_metrics"]),
                "parameters_json": json.dumps({"comparisons": result["model_comparisons"], "series_range": result["series_range"]}),
            },
        )


def _render_forecasting_md(res: dict[str, Any]) -> str:
    sr = res["series_range"]
    bm = res["best_test_metrics"]
    lines = [
        "# Sales Forecasting Report (Chronological Daily Revenue)",
        "",
        f"- **Trained At (UTC):** {res['trained_at']}",
        f"- **Selected Model (by Validation RMSE):** `{res['best_model']}`",
        f"- **Saved Artifact:** `{res['artifact_path']}`",
        "",
        "## 1. Time Series Scope & Chronological Splits",
        "",
        f"- **Continuous Daily Series:** `{sr['start_date']}` to `{sr['end_date']}` ({sr['total_days']} days, zero-filled for missing dates; 2016 sparse pilot period and incomplete late-August 2018 tail excluded).",
        f"- **Training Split:** `{sr['train_period']}`",
        f"- **Validation Split:** `{sr['val_period']}`",
        f"- **Test Split (Holdout):** `{sr['test_period']}`",
        "- **Leakage Prevention:** All lag (`lag_1`, `lag_7`, `lag_14`, `lag_28`) and rolling statistics (`rolling_mean_7`, `rolling_std_7`, `rolling_mean_28`) use `shift(1)` prior to rolling windows.",
        "",
        "## 2. Model Evaluation Results",
        "",
        "| Model | Val MAE (BRL) | Val RMSE (BRL) | Val MAPE (%) | Test MAE (BRL) | Test RMSE (BRL) | Test MAPE (%) |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for r in res["model_comparisons"]:
        v, t = r["val_metrics"], r["test_metrics"]
        lines.append(
            f"| {r['model']} | R$ {v['mae']:,.2f} | R$ {v['rmse']:,.2f} | {v['mape_pct']}% | "
            f"R$ {t['mae']:,.2f} | R$ {t['rmse']:,.2f} | {t['mape_pct']}% |"
        )

    lines.extend(
        [
            "",
            f"Best Test Performance (`{res['best_model']}`): **MAE = R$ {bm['mae']:,.2f}**, **RMSE = R$ {bm['rmse']:,.2f}**, **MAPE = {bm['mape_pct']}%**.",
            "",
            f"## 3. Future {res['forecast_horizon_days']}-Day Forecast (Clearly Labeled Forecast — Not Actual Revenue)",
            "",
            "| Forecast Date | Predicted Revenue (BRL) | 95% Lower (BRL) | 95% Upper (BRL) |",
            "|---|---:|---:|---:|",
        ]
    )
    for row in res["future_forecast_preview"]:
        lines.append(
            f"| {row['ds']} | R$ {row['forecast_revenue']:,.2f} | R$ {row['lower_bound_95']:,.2f} | R$ {row['upper_bound_95']:,.2f} |"
        )

    lines.extend(
        [
            "",
            "## 4. Model Limitations",
            "",
            "- Multi-step recursive forecasts depend on previously predicted values, causing uncertainty bands to widen with horizon.",
            "- External promotions (e.g., Black Friday) and marketplace seller onboarding shifts are not modeled via exogenous variables.",
        ]
    )
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    settings = get_settings()
    out = train_sales_forecasting(
        models_dir=PROJECT_ROOT / "trained_models",
        report_dir=settings.reports_dir,
    )
    print(
        f"Forecasting complete | Best={out['best_model']} | "
        f"Test MAE=R$ {out['best_test_metrics']['mae']:,.2f} | "
        f"Test RMSE=R$ {out['best_test_metrics']['rmse']:,.2f} | "
        f"MAPE={out['best_test_metrics']['mape_pct']}%"
    )
