"""Phase 5 Part 1: Exploratory Data Analysis powered directly by PostgreSQL."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.database import engine  # noqa: E402


def _save_plotly(fig: go.Figure, path: Path) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.write_html(str(path), include_plotlyjs="cdn")
    # Return a portable path relative to the reports directory (never an absolute,
    # machine-specific path such as D:\...), e.g. "visualizations/eda/monthly_revenue_trend.html".
    parts = path.parts
    if "visualizations" in parts:
        return Path(*parts[parts.index("visualizations"):]).as_posix()
    return path.name


def run_eda(report_dir: Path, sa_engine=engine) -> dict[str, Any]:
    """Execute full SQL-backed EDA on omni_commerce_db and export charts + eda_report.md."""
    viz_dir = report_dir / "visualizations" / "eda"
    viz_dir.mkdir(parents=True, exist_ok=True)

    with sa_engine.connect() as conn:
        # 1. Order status distribution (all orders)
        status_df = pd.read_sql(
            text("""
                SELECT o.order_status,
                       COUNT(DISTINCT o.order_id) AS order_count,
                       COALESCE(SUM(op.order_payment), 0)::float AS payment_total
                FROM orders o
                LEFT JOIN (
                    SELECT order_id, SUM(payment_value) AS order_payment
                    FROM payments
                    GROUP BY order_id
                ) op ON o.order_id = op.order_id
                GROUP BY o.order_status
                ORDER BY order_count DESC
            """),
            conn,
        )

        # 2. Core completed-sales KPIs (delivered orders only; order-level payment aggregation prevents fan-out)
        kpi_row = conn.execute(
            text("""
                WITH delivered_orders AS (
                    SELECT o.order_id, o.customer_id
                    FROM orders o
                    WHERE o.order_status = 'delivered'
                ),
                order_pay AS (
                    SELECT p.order_id, SUM(p.payment_value)::float AS payment_total
                    FROM payments p
                    JOIN delivered_orders d ON p.order_id = d.order_id
                    GROUP BY p.order_id
                ),
                order_items_agg AS (
                    SELECT oi.order_id,
                           SUM(oi.price)::float AS items_price,
                           SUM(oi.freight_value)::float AS items_freight,
                           COUNT(*)::int AS item_count
                    FROM order_items oi
                    JOIN delivered_orders d ON oi.order_id = d.order_id
                    GROUP BY oi.order_id
                )
                SELECT
                    (SELECT COUNT(*) FROM orders) AS total_all_orders,
                    COUNT(DISTINCT d.order_id) AS total_delivered_orders,
                    COUNT(DISTINCT c.customer_unique_id) AS delivered_unique_customers,
                    COALESCE(SUM(op.payment_total), 0)::float AS total_revenue_payments,
                    COALESCE(AVG(op.payment_total), 0)::float AS avg_order_value_payments,
                    COALESCE(SUM(oia.items_price), 0)::float AS total_item_gmv,
                    COALESCE(SUM(oia.items_freight), 0)::float AS total_freight,
                    COALESCE(SUM(oia.item_count), 0)::int AS total_items_sold
                FROM delivered_orders d
                JOIN customers c ON d.customer_id = c.customer_id
                LEFT JOIN order_pay op ON d.order_id = op.order_id
                LEFT JOIN order_items_agg oia ON d.order_id = oia.order_id
            """)
        ).fetchone()._mapping

        # 3. Monthly & yearly sales trends (delivered orders)
        monthly_df = pd.read_sql(
            text("""
                WITH order_pay AS (
                    SELECT order_id, SUM(payment_value)::float AS payment_total
                    FROM payments
                    GROUP BY order_id
                )
                SELECT to_char(date_trunc('month', o.order_purchase_timestamp AT TIME ZONE 'UTC'), 'YYYY-MM') AS year_month,
                       EXTRACT(YEAR FROM o.order_purchase_timestamp AT TIME ZONE 'UTC')::int AS year,
                       COUNT(DISTINCT o.order_id) AS orders_count,
                       COUNT(DISTINCT c.customer_unique_id) AS unique_customers,
                       COALESCE(SUM(op.payment_total), 0)::float AS revenue,
                       COALESCE(AVG(op.payment_total), 0)::float AS avg_order_value
                FROM orders o
                JOIN customers c ON o.customer_id = c.customer_id
                LEFT JOIN order_pay op ON o.order_id = op.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY 1, 2
                ORDER BY 1
            """),
            conn,
        )

        yearly_df = pd.read_sql(
            text("""
                WITH order_pay AS (
                    SELECT order_id, SUM(payment_value)::float AS payment_total
                    FROM payments
                    GROUP BY order_id
                )
                SELECT EXTRACT(YEAR FROM o.order_purchase_timestamp AT TIME ZONE 'UTC')::int AS year,
                       COUNT(DISTINCT o.order_id) AS orders_count,
                       COALESCE(SUM(op.payment_total), 0)::float AS revenue,
                       COALESCE(AVG(op.payment_total), 0)::float AS avg_order_value
                FROM orders o
                LEFT JOIN order_pay op ON o.order_id = op.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY 1
                ORDER BY 1
            """),
            conn,
        )

        # 4. Category performance (delivered items: item price + freight; no payment fan-out)
        category_df = pd.read_sql(
            text("""
                SELECT COALESCE(pc.product_category_name_english, 'uncategorized') AS category,
                       COUNT(*)::int AS items_sold,
                       COUNT(DISTINCT oi.order_id)::int AS orders_count,
                       COUNT(DISTINCT oi.product_id)::int AS distinct_products,
                       SUM(oi.price)::float AS item_revenue,
                       SUM(oi.freight_value)::float AS freight_total,
                       AVG(oi.price)::float AS avg_item_price
                FROM order_items oi
                JOIN orders o ON oi.order_id = o.order_id
                JOIN products p ON oi.product_id = p.product_id
                LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                WHERE o.order_status = 'delivered'
                GROUP BY 1
                ORDER BY item_revenue DESC
            """),
            conn,
        )

        # 5. State-level revenue & delivery performance (delivered orders)
        state_df = pd.read_sql(
            text("""
                WITH order_pay AS (
                    SELECT order_id, SUM(payment_value)::float AS payment_total
                    FROM payments
                    GROUP BY order_id
                )
                SELECT c.customer_state AS state,
                       COUNT(DISTINCT o.order_id)::int AS orders_count,
                       COUNT(DISTINCT c.customer_unique_id)::int AS unique_customers,
                       COALESCE(SUM(op.payment_total), 0)::float AS revenue,
                       COALESCE(AVG(op.payment_total), 0)::float AS avg_order_value,
                       AVG(
                           CASE WHEN o.order_delivered_customer_date IS NOT NULL
                           THEN EXTRACT(EPOCH FROM (o.order_delivered_customer_date - o.order_purchase_timestamp)) / 86400.0
                           END
                       )::float AS avg_delivery_days,
                       AVG(
                           CASE WHEN o.order_delivered_customer_date IS NOT NULL
                           THEN CASE WHEN o.order_delivered_customer_date > o.order_estimated_delivery_date THEN 1.0 ELSE 0.0 END
                           END
                       )::float * 100.0 AS late_delivery_pct
                FROM orders o
                JOIN customers c ON o.customer_id = c.customer_id
                LEFT JOIN order_pay op ON o.order_id = op.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY c.customer_state
                ORDER BY revenue DESC
            """),
            conn,
        )

        # 6. Payment methods (on delivered orders)
        payments_df = pd.read_sql(
            text("""
                SELECT p.payment_type,
                       COUNT(*)::int AS transaction_count,
                       COUNT(DISTINCT p.order_id)::int AS orders_count,
                       SUM(p.payment_value)::float AS total_payment_value,
                       AVG(p.payment_value)::float AS avg_payment_value,
                       AVG(p.payment_installments)::float AS avg_installments
                FROM payments p
                JOIN orders o ON p.order_id = o.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY p.payment_type
                ORDER BY total_payment_value DESC
            """),
            conn,
        )

        # 7. Customer-level spend & frequency (delivered orders, grouped by customer_unique_id)
        customer_df = pd.read_sql(
            text("""
                WITH order_pay AS (
                    SELECT order_id, SUM(payment_value)::float AS payment_total
                    FROM payments
                    GROUP BY order_id
                )
                SELECT c.customer_unique_id,
                       COUNT(DISTINCT o.order_id)::int AS frequency,
                       COALESCE(SUM(op.payment_total), 0)::float AS total_spend,
                       MIN(o.order_purchase_timestamp) AS first_purchase,
                       MAX(o.order_purchase_timestamp) AS last_purchase
                FROM orders o
                JOIN customers c ON o.customer_id = c.customer_id
                LEFT JOIN order_pay op ON o.order_id = op.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY c.customer_unique_id
            """),
            conn,
        )

        # 8. Top products (delivered orders)
        top_products_df = pd.read_sql(
            text("""
                SELECT oi.product_id,
                       COALESCE(pc.product_category_name_english, 'uncategorized') AS category,
                       COUNT(*)::int AS units_sold,
                       COUNT(DISTINCT oi.order_id)::int AS orders_count,
                       SUM(oi.price)::float AS total_revenue,
                       AVG(oi.price)::float AS avg_price
                FROM order_items oi
                JOIN orders o ON oi.order_id = o.order_id
                JOIN products p ON oi.product_id = p.product_id
                LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                WHERE o.order_status = 'delivered'
                GROUP BY oi.product_id, 2
                ORDER BY total_revenue DESC
                LIMIT 20
            """),
            conn,
        )

        # 9. Delivery duration & delay metrics (delivered orders with non-null delivery date)
        delivery_stats = conn.execute(
            text("""
                SELECT
                    COUNT(*) AS delivered_with_timestamp,
                    AVG(EXTRACT(EPOCH FROM (order_delivered_customer_date - order_purchase_timestamp)) / 86400.0)::float AS avg_actual_days,
                    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (order_delivered_customer_date - order_purchase_timestamp)) / 86400.0)::float AS median_actual_days,
                    AVG(EXTRACT(EPOCH FROM (order_estimated_delivery_date - order_purchase_timestamp)) / 86400.0)::float AS avg_estimated_days,
                    AVG(EXTRACT(EPOCH FROM (order_delivered_customer_date - order_estimated_delivery_date)) / 86400.0)::float AS avg_delay_vs_estimate_days,
                    SUM(CASE WHEN order_delivered_customer_date > order_estimated_delivery_date THEN 1 ELSE 0 END)::int AS late_orders,
                    AVG(CASE WHEN order_delivered_customer_date > order_estimated_delivery_date THEN 1.0 ELSE 0.0 END)::float * 100.0 AS late_pct
                FROM orders
                WHERE order_status = 'delivered'
                  AND order_delivered_customer_date IS NOT NULL
            """)
        ).fetchone()._mapping

        # 10. Reviews distribution & delivery delay vs review score
        review_dist_df = pd.read_sql(
            text("""
                SELECT r.review_score, COUNT(*)::int AS review_count
                FROM reviews r
                GROUP BY r.review_score
                ORDER BY r.review_score
            """),
            conn,
        )

        review_category_df = pd.read_sql(
            text("""
                WITH order_cat AS (
                    SELECT DISTINCT oi.order_id,
                           COALESCE(pc.product_category_name_english, 'uncategorized') AS category
                    FROM order_items oi
                    JOIN products p ON oi.product_id = p.product_id
                    LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                )
                SELECT oc.category,
                       COUNT(*)::int AS review_count,
                       AVG(r.review_score)::float AS avg_review_score
                FROM reviews r
                JOIN orders o ON r.order_id = o.order_id
                JOIN order_cat oc ON o.order_id = oc.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY oc.category
                HAVING COUNT(*) >= 50
                ORDER BY avg_review_score DESC
            """),
            conn,
        )

        delay_review_df = pd.read_sql(
            text("""
                WITH order_rev AS (
                    SELECT order_id, AVG(review_score)::float AS avg_score
                    FROM reviews
                    GROUP BY order_id
                ),
                delivered_delays AS (
                    SELECT o.order_id,
                           EXTRACT(EPOCH FROM (o.order_delivered_customer_date - o.order_estimated_delivery_date)) / 86400.0 AS delay_days,
                           orv.avg_score
                    FROM orders o
                    JOIN order_rev orv ON o.order_id = orv.order_id
                    WHERE o.order_status = 'delivered'
                      AND o.order_delivered_customer_date IS NOT NULL
                )
                SELECT
                    CASE
                        WHEN delay_days <= -7 THEN '1. Early (>7d)'
                        WHEN delay_days <= 0 THEN '2. On Time (0-7d early)'
                        WHEN delay_days <= 3 THEN '3. Late 1-3d'
                        WHEN delay_days <= 7 THEN '4. Late 4-7d'
                        ELSE '5. Very Late (>7d)'
                    END AS delivery_bucket,
                    COUNT(*)::int AS orders_count,
                    AVG(avg_score)::float AS avg_review_score
                FROM delivered_delays
                GROUP BY 1
                ORDER BY 1
            """),
            conn,
        )

    # Customer metrics summary
    total_all_unique_customers = 96096
    with sa_engine.connect() as conn:
        total_all_unique_customers = int(
            conn.execute(text("SELECT COUNT(DISTINCT customer_unique_id) FROM customers")).scalar_one()
        )
        avg_review_all = float(conn.execute(text("SELECT AVG(review_score)::float FROM reviews")).scalar_one())

    repeat_customers = int((customer_df["frequency"] > 1).sum())
    one_time_customers = int((customer_df["frequency"] == 1).sum())
    delivered_unique = int(len(customer_df))
    repeat_rate_pct = round(repeat_customers / delivered_unique * 100.0, 2) if delivered_unique else 0.0

    spend_quantiles = customer_df["total_spend"].quantile([0.0, 0.25, 0.5, 0.75, 0.95, 0.99, 1.0]).to_dict()

    # Visualizations (Plotly interactive HTML + Matplotlib PNG)
    charts: dict[str, str] = {}

    # Chart 1: Monthly Revenue & Orders
    fig_rev = px.line(
        monthly_df,
        x="year_month",
        y="revenue",
        markers=True,
        title="Monthly Completed Revenue (Delivered Orders, BRL)",
        labels={"year_month": "Month", "revenue": "Revenue (R$)"},
    )
    charts["monthly_revenue_html"] = _save_plotly(fig_rev, viz_dir / "monthly_revenue_trend.html")
    plt.figure(figsize=(11, 4.5))
    plt.plot(monthly_df["year_month"], monthly_df["revenue"] / 1e6, marker="o", color="#2563eb", linewidth=2)
    plt.xticks(rotation=45, ha="right", fontsize=8)
    plt.ylabel("Revenue (Million R$)")
    plt.title("Monthly Completed Revenue (Delivered Orders)")
    plt.grid(alpha=0.25)
    plt.tight_layout()
    plt.savefig(viz_dir / "monthly_revenue_trend.png", dpi=150)
    plt.close()

    # Chart 2: Top 15 Categories by Item Revenue
    top15_cat = category_df.head(15).sort_values("item_revenue")
    fig_cat = px.bar(
        top15_cat,
        x="item_revenue",
        y="category",
        orientation="h",
        title="Top 15 Product Categories by Item Revenue (Delivered Orders, BRL)",
        labels={"item_revenue": "Item Revenue (R$)", "category": "Category"},
    )
    charts["category_revenue_html"] = _save_plotly(fig_cat, viz_dir / "category_revenue_top15.html")
    plt.figure(figsize=(10, 5.5))
    plt.barh(top15_cat["category"], top15_cat["item_revenue"] / 1e3, color="#0ea5e9")
    plt.xlabel("Item Revenue (Thousand R$)")
    plt.title("Top 15 Product Categories by Item Revenue")
    plt.tight_layout()
    plt.savefig(viz_dir / "category_revenue_top15.png", dpi=150)
    plt.close()

    # Chart 3: State Revenue & Late Delivery %
    fig_state = px.bar(
        state_df.head(15),
        x="state",
        y="revenue",
        color="late_delivery_pct",
        title="Top 15 States by Revenue & Late Delivery Rate (%)",
        labels={"state": "State", "revenue": "Revenue (R$)", "late_delivery_pct": "Late %"},
        color_continuous_scale="RdYlGn_r",
    )
    charts["state_revenue_html"] = _save_plotly(fig_state, viz_dir / "state_revenue_and_delivery.html")
    fig, ax1 = plt.subplots(figsize=(10, 4.5))
    top_states = state_df.head(15)
    ax1.bar(top_states["state"], top_states["revenue"] / 1e6, color="#3b82f6", alpha=0.85, label="Revenue (M R$)")
    ax1.set_ylabel("Revenue (Million R$)", color="#1d4ed8")
    ax2 = ax1.twinx()
    ax2.plot(top_states["state"], top_states["late_delivery_pct"], color="#dc2626", marker="o", label="Late Delivery %")
    ax2.set_ylabel("Late Delivery (%)", color="#dc2626")
    plt.title("Top 15 States: Revenue vs Late Delivery Percentage")
    plt.tight_layout()
    plt.savefig(viz_dir / "state_revenue_and_delivery.png", dpi=150)
    plt.close()

    # Chart 4: Payment Methods
    fig_pay = px.bar(
        payments_df,
        x="payment_type",
        y="total_payment_value",
        text="orders_count",
        title="Payment Methods by Total Value & Order Count (Delivered Orders)",
        labels={"payment_type": "Payment Type", "total_payment_value": "Total Payment Value (R$)"},
    )
    charts["payment_methods_html"] = _save_plotly(fig_pay, viz_dir / "payment_methods_distribution.html")

    # Chart 5: Order Status Distribution
    fig_status = px.bar(
        status_df,
        x="order_status",
        y="order_count",
        title="Order Status Distribution (All 99,441 Orders)",
        labels={"order_status": "Order Status", "order_count": "Orders"},
    )
    charts["order_status_html"] = _save_plotly(fig_status, viz_dir / "order_status_distribution.html")

    # Chart 6: Delivery Delay Bucket vs Review Score
    fig_del_rev = px.bar(
        delay_review_df,
        x="delivery_bucket",
        y="avg_review_score",
        text=delay_review_df["avg_review_score"].round(2),
        title="Impact of Delivery Delay on Customer Review Score",
        labels={"delivery_bucket": "Delivery Timeliness", "avg_review_score": "Average Review Score (1-5)"},
    )
    charts["delay_vs_review_html"] = _save_plotly(fig_del_rev, viz_dir / "delivery_delay_vs_review_score.html")
    plt.figure(figsize=(9, 4.5))
    bars = plt.bar(delay_review_df["delivery_bucket"], delay_review_df["avg_review_score"], color=["#16a34a", "#22c55e", "#f59e0b", "#ea580c", "#dc2626"])
    plt.ylim(0, 5.2)
    plt.ylabel("Average Review Score (1-5)")
    plt.title("Customer Review Score vs Delivery Timeliness")
    plt.xticks(rotation=15, ha="right")
    for b in bars:
        h = b.get_height()
        plt.text(b.get_x() + b.get_width() / 2, h + 0.08, f"{h:.2f}", ha="center", fontsize=9)
    plt.tight_layout()
    plt.savefig(viz_dir / "delivery_delay_vs_review_score.png", dpi=150)
    plt.close()

    # Chart 7: Review Score Distribution
    fig_rev_dist = px.bar(
        review_dist_df,
        x="review_score",
        y="review_count",
        title="Customer Review Score Distribution (All 99,224 Reviews)",
        labels={"review_score": "Review Score", "review_count": "Count"},
    )
    charts["review_dist_html"] = _save_plotly(fig_rev_dist, viz_dir / "review_score_distribution.html")

    summary: dict[str, Any] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "business_rules": {
            "completed_revenue_status": "delivered",
            "excluded_from_revenue": ["canceled", "unavailable", "shipped", "invoiced", "processing", "created", "approved"],
            "revenue_aggregation": "Payments aggregated per order_id before order joins; item-level analytics sum order_items.price.",
            "clv_definition": "Historical observed gross spend (sum of delivered order payments) per customer_unique_id; margin/COGS unavailable in Olist.",
        },
        "sales_kpis": {
            "total_all_orders": int(kpi_row["total_all_orders"]),
            "total_delivered_orders": int(kpi_row["total_delivered_orders"]),
            "total_revenue_payments_brl": round(float(kpi_row["total_revenue_payments"]), 2),
            "average_order_value_brl": round(float(kpi_row["avg_order_value_payments"]), 2),
            "total_item_gmv_brl": round(float(kpi_row["total_item_gmv"]), 2),
            "total_freight_brl": round(float(kpi_row["total_freight"]), 2),
            "total_items_sold": int(kpi_row["total_items_sold"]),
        },
        "order_status_distribution": status_df.to_dict("records"),
        "yearly_sales": yearly_df.to_dict("records"),
        "monthly_sales": monthly_df.to_dict("records"),
        "top_10_categories": category_df.head(10).to_dict("records"),
        "bottom_5_categories": category_df.tail(5).to_dict("records"),
        "top_10_states": state_df.head(10).to_dict("records"),
        "payment_methods": payments_df.to_dict("records"),
        "customer_metrics": {
            "total_unique_customers_all_statuses": total_all_unique_customers,
            "delivered_unique_customers": delivered_unique,
            "one_time_customers": one_time_customers,
            "repeat_customers": repeat_customers,
            "repeat_customer_pct": repeat_rate_pct,
            "avg_purchase_frequency": round(float(customer_df["frequency"].mean()), 4),
            "avg_historical_clv_brl": round(float(customer_df["total_spend"].mean()), 2),
            "median_historical_clv_brl": round(float(customer_df["total_spend"].median()), 2),
            "spend_quantiles_brl": {str(k): round(float(v), 2) for k, v in spend_quantiles.items()},
        },
        "top_10_products": top_products_df.head(10).to_dict("records"),
        "delivery_metrics": {
            "delivered_with_timestamp": int(delivery_stats["delivered_with_timestamp"]),
            "avg_actual_delivery_days": round(float(delivery_stats["avg_actual_days"]), 2),
            "median_actual_delivery_days": round(float(delivery_stats["median_actual_days"]), 2),
            "avg_estimated_delivery_days": round(float(delivery_stats["avg_estimated_days"]), 2),
            "avg_days_ahead_of_estimate": round(-float(delivery_stats["avg_delay_vs_estimate_days"]), 2),
            "late_orders_count": int(delivery_stats["late_orders"]),
            "late_delivery_pct": round(float(delivery_stats["late_pct"]), 2),
        },
        "review_metrics": {
            "total_reviews": int(review_dist_df["review_count"].sum()),
            "avg_review_score": round(avg_review_all, 3),
            "score_distribution": review_dist_df.to_dict("records"),
            "top_5_reviewed_categories": review_category_df.head(5).to_dict("records"),
            "bottom_5_reviewed_categories": review_category_df.tail(5).to_dict("records"),
            "delay_vs_review": delay_review_df.to_dict("records"),
        },
        "charts": charts,
    }

    (report_dir / "eda_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    (report_dir / "eda_report.md").write_text(_render_eda_markdown(summary), encoding="utf-8")
    return summary


def _render_eda_markdown(s: dict[str, Any]) -> str:
    k = s["sales_kpis"]
    c = s["customer_metrics"]
    d = s["delivery_metrics"]
    r = s["review_metrics"]
    lines = [
        "# Phase 5 Exploratory Data Analysis (EDA) Report",
        "",
        f"- **Generated (UTC):** {s['generated_at_utc']}",
        "- **Data Source:** PostgreSQL (`omni_commerce_db`)",
        "",
        "## Business Rules & Aggregation Safeguards",
        "",
        f"- **Completed Sales Definition:** Only orders with `order_status = 'delivered'` (`{k['total_delivered_orders']:,}` of `{k['total_all_orders']:,}` total orders) are included in recognized revenue. Canceled (`625`) and unavailable (`609`) orders are strictly excluded.",
        "- **No Fan-Out Double Counting:** Order-level revenue sums `payments.payment_value` grouped by `order_id` prior to joining customer/order attributes. Product/category analyses sum `order_items.price` directly at the line-item grain.",
        f"- **CLV Definition:** {s['business_rules']['clv_definition']}",
        "",
        "## 1. Sales Analysis",
        "",
        f"- **Total Completed Revenue (Payments):** R$ {k['total_revenue_payments_brl']:,.2f}",
        f"- **Total Delivered Item GMV (`price`):** R$ {k['total_item_gmv_brl']:,.2f} (+ R$ {k['total_freight_brl']:,.2f} freight across {k['total_items_sold']:,} items)",
        f"- **Average Order Value (AOV):** R$ {k['average_order_value_brl']:,.2f}",
        "",
        "### Yearly Revenue Breakdown",
        "| Year | Delivered Orders | Revenue (BRL) | Avg Order Value (BRL) |",
        "|---|---:|---:|---:|",
    ]
    for y in s["yearly_sales"]:
        lines.append(f"| {y['year']} | {y['orders_count']:,} | R$ {y['revenue']:,.2f} | R$ {y['avg_order_value']:,.2f} |")

    lines.extend(["", "### Top 10 Product Categories (Item Revenue)", "| Category | Items Sold | Item Revenue (BRL) | Avg Price (BRL) |", "|---|---:|---:|---:|"])
    for cat in s["top_10_categories"]:
        lines.append(f"| `{cat['category']}` | {cat['items_sold']:,} | R$ {cat['item_revenue']:,.2f} | R$ {cat['avg_item_price']:,.2f} |")

    lines.extend(["", "### Payment Methods (Delivered Orders)", "| Payment Type | Transactions | Orders | Total Value (BRL) | Avg Installments |", "|---|---:|---:|---:|---:|"])
    for p in s["payment_methods"]:
        lines.append(f"| `{p['payment_type']}` | {p['transaction_count']:,} | {p['orders_count']:,} | R$ {p['total_payment_value']:,.2f} | {p['avg_installments']:.2f} |")

    lines.extend(
        [
            "",
            "## 2. Customer Analysis",
            "",
            f"- **Total Unique Customers (All Orders):** {c['total_unique_customers_all_statuses']:,}",
            f"- **Delivered Unique Customers:** {c['delivered_unique_customers']:,}",
            f"- **One-Time vs Repeat Customers:** {c['one_time_customers']:,} one-time vs **{c['repeat_customers']:,} repeat ({c['repeat_customer_pct']}%)**",
            f"- **Average Purchase Frequency (Delivered):** {c['avg_purchase_frequency']:.4f} orders/customer",
            f"- **Observed Historical CLV:** Mean R$ {c['avg_historical_clv_brl']:,.2f} | Median R$ {c['median_historical_clv_brl']:,.2f} | 95th Percentile R$ {c['spend_quantiles_brl']['0.95']:,.2f}",
            "",
            "### Top 10 States by Revenue & Delivery Speed",
            "| State | Orders | Unique Customers | Revenue (BRL) | Avg Delivery (Days) | Late Delivery % |",
            "|---|---:|---:|---:|---:|---:|",
        ]
    )
    for st in s["top_10_states"]:
        lines.append(
            f"| {st['state']} | {st['orders_count']:,} | {st['unique_customers']:,} | R$ {st['revenue']:,.2f} | "
            f"{st['avg_delivery_days']:.2f} | {st['late_delivery_pct']:.2f}% |"
        )

    lines.extend(
        [
            "",
            "## 3. Delivery & Logistics Analysis",
            "",
            f"- **Evaluated Delivered Orders (with delivery timestamp):** {d['delivered_with_timestamp']:,}",
            f"- **Average Actual Delivery Time:** {d['avg_actual_delivery_days']} days (Median: {d['median_actual_delivery_days']} days)",
            f"- **Average Estimated Window:** {d['avg_estimated_delivery_days']} days (orders arrive on average {d['avg_days_ahead_of_estimate']} days ahead of estimate)",
            f"- **Late Deliveries:** {d['late_orders_count']:,} orders (**{d['late_delivery_pct']}%** delivered after estimated date)",
            "",
            "## 4. Customer Review Analysis",
            "",
            f"- **Total Reviews:** {r['total_reviews']:,} | **Overall Mean Score:** {r['avg_review_score']} / 5.0",
            "",
            "### Delivery Timeliness vs Review Score",
            "| Delivery Timeliness | Orders | Avg Review Score |",
            "|---|---:|---:|",
        ]
    )
    for dr in r["delay_vs_review"]:
        lines.append(f"| {dr['delivery_bucket']} | {dr['orders_count']:,} | {dr['avg_review_score']:.2f} |")

    lines.extend(
        [
            "",
            "## 5. Key Business Insights",
            "",
            "1. **Late deliveries severely penalize customer satisfaction:** Orders arriving early/on time average above 4.2 stars, whereas orders delayed >7 days drop sharply.",
            "2. **Marketplace growth with low retention:** Olist scaled rapidly from 2017 into 2018, yet only ~3% of delivered customers placed more than one order—making retention & customer experience key growth levers.",
            "3. **Geographic concentration:** São Paulo (`SP`) dominates order volume and enjoys the fastest delivery times, while northern/northeastern states experience significantly longer transit times and higher late-delivery rates.",
            "4. **Credit card dominance:** Credit cards account for the majority of revenue and enable installment purchasing.",
        ]
    )
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    settings = get_settings()
    res = run_eda(report_dir=settings.reports_dir)
    print(
        f"EDA complete | Delivered Orders={res['sales_kpis']['total_delivered_orders']:,} | "
        f"Revenue=R$ {res['sales_kpis']['total_revenue_payments_brl']:,.2f} | "
        f"Late={res['delivery_metrics']['late_delivery_pct']}%"
    )
