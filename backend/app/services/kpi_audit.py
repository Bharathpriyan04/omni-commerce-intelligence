"""KPI audit: reconcile every dashboard headline KPI against an independent query.

The dashboard reads the materialized view ``mv_order_fact_summary``. This module recomputes the
same KPIs straight from the base tables (orders, customers, payments, reviews) with different SQL,
then compares the two. A KPI is reported as:

* ``pass``        - dashboard value matches the independent value within tolerance
* ``fail``        - values disagree (the dashboard number should not be trusted)
* ``unavailable`` - the source data needed for the KPI is missing, so no number is claimed

No value is ever replaced by a default: missing data is reported as ``unavailable``, never as 0.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.exceptions import DatabaseUnavailableError
from app.schemas.common import GlobalFilterParams
from app.services.analytics_service import get_dashboard_summary

Status = Literal["pass", "fail", "unavailable"]


class KpiCheck(BaseModel):
    metric: str
    dashboard_value: float | int | None
    independent_value: float | int | None
    tolerance: float
    status: Status
    source_tables: list[str]
    calculation: str
    detail: str | None = None


class KpiAuditReport(BaseModel):
    generated_at: datetime
    overall_status: Status
    passed: int
    failed: int
    unavailable: int
    materialized_view_fresh: bool
    materialized_view_detail: str
    checks: list[KpiCheck]


def _compare(
    metric: str,
    dashboard: float | int | None,
    independent: float | int | None,
    *,
    tolerance: float,
    tables: list[str],
    calculation: str,
    detail: str | None = None,
) -> KpiCheck:
    if dashboard is None or independent is None:
        status: Status = "unavailable"
    else:
        status = "pass" if abs(float(dashboard) - float(independent)) <= tolerance else "fail"
    return KpiCheck(
        metric=metric,
        dashboard_value=dashboard,
        independent_value=independent,
        tolerance=tolerance,
        status=status,
        source_tables=tables,
        calculation=calculation,
        detail=detail,
    )


def _scalar(db: Session, sql: str) -> Any:
    return db.execute(text(sql)).scalar()


def run_kpi_audit(db: Session) -> KpiAuditReport:
    """Recompute headline KPIs (default, unfiltered scope) from base tables and compare."""
    try:
        dash = get_dashboard_summary(db, GlobalFilterParams(), use_cache=False)

        revenue = _scalar(
            db,
            """
            SELECT SUM(p.payment_value)::float
            FROM payments p JOIN orders o ON o.order_id = p.order_id
            WHERE o.order_status = 'delivered'
            """,
        )
        delivered_orders = _scalar(db, "SELECT COUNT(*) FROM orders WHERE order_status = 'delivered'")
        all_orders = _scalar(db, "SELECT COUNT(*) FROM orders")
        customers = _scalar(
            db,
            """
            SELECT COUNT(DISTINCT c.customer_unique_id)
            FROM orders o JOIN customers c ON c.customer_id = o.customer_id
            WHERE o.order_status = 'delivered'
            """,
        )
        # AOV is averaged over delivered orders that have a payment record. An order with no payment
        # has no known value, so it is excluded from the denominator (not counted as R$ 0).
        orders_with_payment = _scalar(
            db,
            """
            SELECT COUNT(*) FROM orders o
            WHERE o.order_status = 'delivered'
              AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.order_id)
            """,
        )
        orders_without_payment = int(delivered_orders or 0) - int(orders_with_payment or 0)
        aov = (revenue / orders_with_payment) if revenue is not None and orders_with_payment else None

        # Per-order review average first, then average across orders (not across raw reviews).
        avg_review = _scalar(
            db,
            """
            SELECT AVG(order_avg)::float FROM (
                SELECT AVG(r.review_score) AS order_avg
                FROM reviews r JOIN orders o ON o.order_id = r.order_id
                WHERE o.order_status = 'delivered'
                GROUP BY r.order_id
            ) t
            """,
        )
        delivered_dates = _scalar(
            db,
            """
            SELECT COUNT(*) FROM orders
            WHERE order_status = 'delivered' AND order_delivered_customer_date IS NOT NULL
            """,
        )
        late_orders = _scalar(
            db,
            """
            SELECT COUNT(*) FROM orders
            WHERE order_status = 'delivered'
              AND order_delivered_customer_date IS NOT NULL
              AND order_delivered_customer_date > order_estimated_delivery_date
            """,
        )
        late_pct = (100.0 * late_orders / delivered_dates) if delivered_dates else None

        mv_rows = _scalar(db, "SELECT COUNT(*) FROM mv_order_fact_summary")
        mv_last_order = _scalar(db, "SELECT MAX(order_purchase_timestamp) FROM mv_order_fact_summary")
        base_last_order = _scalar(db, "SELECT MAX(order_purchase_timestamp) FROM orders")
    except SQLAlchemyError as exc:
        raise DatabaseUnavailableError() from exc

    mv_fresh = int(mv_rows or 0) == int(all_orders or 0) and mv_last_order == base_last_order
    mv_detail = (
        f"materialized view rows={mv_rows}, orders rows={all_orders}; "
        f"latest purchase in view={mv_last_order}, in orders={base_last_order}"
    )

    checks = [
        _compare(
            "total_revenue",
            dash.total_revenue,
            round(revenue, 2) if revenue is not None else None,
            tolerance=0.01,
            tables=["orders", "payments"],
            calculation="SUM(payments.payment_value) for orders with status 'delivered'",
        ),
        _compare(
            "total_orders (delivered)",
            dash.total_orders,
            delivered_orders,
            tolerance=0,
            tables=["orders"],
            calculation="COUNT(orders) where order_status = 'delivered'",
        ),
        _compare(
            "total_all_status_orders",
            dash.total_all_status_orders,
            all_orders,
            tolerance=0,
            tables=["orders"],
            calculation="COUNT(orders), all statuses",
        ),
        _compare(
            "total_customers (unique, delivered)",
            dash.total_customers,
            customers,
            tolerance=0,
            tables=["orders", "customers"],
            calculation="COUNT(DISTINCT customers.customer_unique_id) over delivered orders",
        ),
        _compare(
            "average_order_value",
            dash.average_order_value,
            round(aov, 2) if aov is not None else None,
            tolerance=0.01,
            tables=["orders", "payments"],
            calculation="delivered revenue / delivered orders that have a payment record",
            detail=(
                f"{orders_without_payment} delivered order(s) have no payment record and are excluded from the average"
                if orders_without_payment
                else None
            ),
        ),
        _compare(
            "average_review_score",
            dash.average_review_score,
            round(avg_review, 3) if avg_review is not None else None,
            tolerance=0.001,
            tables=["orders", "reviews"],
            calculation="mean over delivered orders of the per-order mean review_score",
        ),
        _compare(
            "late_delivery_pct",
            dash.delivery_performance.late_delivery_pct,
            round(late_pct, 2) if late_pct is not None else None,
            tolerance=0.01,
            tables=["orders"],
            calculation="delivered orders with a delivery date later than the estimate / delivered orders with a delivery date",
        ),
        _compare(
            "evaluated_delivery_orders",
            dash.delivery_performance.evaluated_orders,
            delivered_dates,
            tolerance=0,
            tables=["orders"],
            calculation="COUNT delivered orders with order_delivered_customer_date IS NOT NULL",
        ),
    ]

    passed = sum(c.status == "pass" for c in checks)
    failed = sum(c.status == "fail" for c in checks)
    unavailable = sum(c.status == "unavailable" for c in checks)
    overall: Status = "fail" if failed or not mv_fresh else ("unavailable" if unavailable else "pass")

    return KpiAuditReport(
        generated_at=datetime.now(timezone.utc),
        overall_status=overall,
        passed=passed,
        failed=failed,
        unavailable=unavailable,
        materialized_view_fresh=mv_fresh,
        materialized_view_detail=mv_detail,
        checks=checks,
    )
