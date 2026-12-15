"""Phase 8 optimized SQL analytics service backed by mv_order_fact_summary & TTL cache."""

from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.cache import analytics_cache
from app.core.exceptions import DatabaseUnavailableError
from app.schemas.analytics import (
    AppliedFiltersEcho,
    CategoryRevenuePoint,
    CategoryReviewPoint,
    CustomerSummaryRow,
    CustomersOverviewResponse,
    DailySalesPoint,
    DashboardSummaryResponse,
    DelayDistributionPoint,
    DelayVsReviewPoint,
    DeliveryOverviewResponse,
    DeliveryPerformanceSummary,
    FrequencyBucketPoint,
    MonthlySalesPoint,
    OrderStatusPoint,
    PaymentMethodPoint,
    ProductPerformanceRow,
    ProductsOverviewResponse,
    ReviewScoreCount,
    ReviewsOverviewResponse,
    SalesOverviewResponse,
    StateDeliveryRow,
    StateRevenuePoint,
)
from app.schemas.common import GlobalFilterParams, PaginationMeta


def _build_mv_filter_sql(
    filters: GlobalFilterParams,
    enforce_delivered_default: bool = True,
) -> tuple[str, dict[str, Any], str]:
    """Build parameterized WHERE clause targeting mv_order_fact_summary aliased as `o`."""
    clauses: list[str] = []
    params: dict[str, Any] = {}

    if filters.start_date:
        clauses.append("o.order_purchase_timestamp >= :start_ts")
        params["start_ts"] = datetime(
            filters.start_date.year, filters.start_date.month, filters.start_date.day, tzinfo=timezone.utc
        )

    if filters.end_date:
        clauses.append("o.order_purchase_timestamp < :end_ts_excl")
        params["end_ts_excl"] = datetime(
            filters.end_date.year, filters.end_date.month, filters.end_date.day, tzinfo=timezone.utc
        ) + timedelta(days=1)

    if filters.state:
        clauses.append("o.customer_state = :state")
        params["state"] = filters.state

    if filters.category:
        clauses.append(
            """
            EXISTS (
                SELECT 1
                FROM order_items oi_f
                JOIN products p_f ON oi_f.product_id = p_f.product_id
                LEFT JOIN product_categories pc_f ON p_f.product_category_name = pc_f.product_category_name
                WHERE oi_f.order_id = o.order_id
                  AND COALESCE(pc_f.product_category_name_english, 'uncategorized') = :category
            )
            """
        )
        params["category"] = filters.category

    if filters.order_status:
        clauses.append("o.order_status = :order_status")
        params["order_status"] = filters.order_status
    elif enforce_delivered_default:
        clauses.append("o.order_status = 'delivered'")

    where_sql = "WHERE " + " AND ".join(clauses) if clauses else ""

    if filters.order_status and filters.order_status != "delivered":
        note = (
            f"Filtered explicitly to order_status='{filters.order_status}'; "
            "values reflect payments/items in that status and are NOT completed delivered sales."
        )
    elif filters.category:
        note = (
            f"Filtered to category='{filters.category}' (delivered orders); "
            "category revenue sums line-item prices within the selected category."
        )
    else:
        note = "Recognized revenue includes completed ('delivered') orders only, aggregated at order level."

    return where_sql, params, note


def _cat_order_rev_cte() -> str:
    return """
        cat_order_rev AS (
            SELECT oi.order_id, SUM(oi.price)::float AS order_revenue
            FROM order_items oi
            JOIN products p ON oi.product_id = p.product_id
            LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
            WHERE COALESCE(pc.product_category_name_english, 'uncategorized') = :category
            GROUP BY oi.order_id
        )
    """


def _echo_filters(filters: GlobalFilterParams, effective_status: str, note: str) -> AppliedFiltersEcho:
    return AppliedFiltersEcho(
        start_date=filters.start_date.isoformat() if filters.start_date else None,
        end_date=filters.end_date.isoformat() if filters.end_date else None,
        category=filters.category,
        state=filters.state,
        order_status=filters.order_status,
        effective_revenue_status=effective_status,
        revenue_note=note,
    )


def _round_opt(val: float | None, digits: int = 2) -> float | None:
    return round(float(val), digits) if val is not None else None


def _cache_key(prefix: str, filters: GlobalFilterParams, extra: dict[str, Any] | None = None) -> str:
    payload = {"f": filters.model_dump(mode="json"), "e": extra or {}}
    return f"{prefix}:{json.dumps(payload, sort_keys=True)}"


def get_dashboard_summary(db: Session, filters: GlobalFilterParams, use_cache: bool = True) -> DashboardSummaryResponse:
    allow_cache = use_cache and isinstance(db, Session)
    key = _cache_key("dashboard", filters)

    def _compute() -> DashboardSummaryResponse:
        try:
            where_rev, params_rev, note = _build_mv_filter_sql(filters, enforce_delivered_default=True)
            no_status_filters = filters.model_copy(update={"order_status": None})
            where_all, params_all, _ = _build_mv_filter_sql(no_status_filters, enforce_delivered_default=False)

            if filters.category:
                rev_join = f"WITH {_cat_order_rev_cte()}"
                rev_expr = "COALESCE(cor.order_revenue, 0.0)"
                join_sql = "LEFT JOIN cat_order_rev cor ON o.order_id = cor.order_id"
            else:
                rev_join = ""
                rev_expr = "o.payment_total"
                join_sql = ""

            row = db.execute(
                text(f"""
                    {rev_join}
                    SELECT
                        COUNT(*)::int AS total_orders,
                        COUNT(DISTINCT o.customer_unique_id)::int AS total_customers,
                        COALESCE(SUM({rev_expr}), 0.0)::float AS total_revenue,
                        COALESCE(AVG({rev_expr}), 0.0)::float AS average_order_value,
                        AVG(o.avg_review_score)::float AS average_review_score,
                        COUNT(o.delivery_days)::int AS evaluated_delivery_orders,
                        AVG(o.delivery_days)::float AS avg_delivery_days,
                        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY o.delivery_days)::float AS median_delivery_days,
                        AVG(o.estimated_days)::float AS avg_estimated_days,
                        COALESCE(SUM(CASE WHEN o.delay_days > 0 THEN 1 ELSE 0 END), 0)::int AS late_orders_count,
                        AVG(CASE WHEN o.delivery_days IS NOT NULL THEN CASE WHEN o.delay_days > 0 THEN 1.0 ELSE 0.0 END END)::float * 100.0 AS late_delivery_pct
                    FROM mv_order_fact_summary o
                    {join_sql}
                    {where_rev}
                """),
                params_rev,
            ).fetchone()._mapping

            total_all_status = int(
                db.execute(
                    text(f"SELECT COUNT(*)::int FROM mv_order_fact_summary o {where_all}"),
                    params_all,
                ).scalar_one()
            )

            categories = [
                r[0]
                for r in db.execute(
                    text("SELECT DISTINCT product_category_name_english FROM product_categories ORDER BY 1")
                ).fetchall()
            ]
            states = [
                r[0]
                for r in db.execute(
                    text("SELECT DISTINCT customer_state FROM mv_order_fact_summary ORDER BY 1")
                ).fetchall()
            ]
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError() from exc

        return DashboardSummaryResponse(
            filters=_echo_filters(filters, filters.order_status or "delivered", note),
            total_revenue=round(float(row["total_revenue"]), 2),
            total_orders=int(row["total_orders"]),
            total_all_status_orders=total_all_status,
            total_customers=int(row["total_customers"]),
            average_order_value=round(float(row["average_order_value"]), 2),
            average_review_score=_round_opt(row["average_review_score"], 3),
            delivery_performance=DeliveryPerformanceSummary(
                evaluated_orders=int(row["evaluated_delivery_orders"]),
                avg_delivery_days=_round_opt(row["avg_delivery_days"], 2),
                median_delivery_days=_round_opt(row["median_delivery_days"], 2),
                avg_estimated_days=_round_opt(row["avg_estimated_days"], 2),
                late_orders_count=int(row["late_orders_count"]),
                late_delivery_pct=_round_opt(row["late_delivery_pct"], 2),
            ),
            available_categories=categories,
            available_states=states,
        )

    return analytics_cache.get_or_compute(
        key,
        _compute,
        use_cache=allow_cache,
        cache_if=lambda res: res.total_all_status_orders > 0,
    )


def get_sales_overview(db: Session, filters: GlobalFilterParams, use_cache: bool = True) -> SalesOverviewResponse:
    allow_cache = use_cache and isinstance(db, Session)
    key = _cache_key("sales", filters)

    def _compute() -> SalesOverviewResponse:
        try:
            where_rev, params_rev, note = _build_mv_filter_sql(filters, enforce_delivered_default=True)
            no_status = filters.model_copy(update={"order_status": None})
            where_all, params_all, _ = _build_mv_filter_sql(no_status, enforce_delivered_default=False)

            if filters.category:
                rev_cte = _cat_order_rev_cte()
                rev_join = "LEFT JOIN cat_order_rev cor ON o.order_id = cor.order_id"
                rev_expr = "COALESCE(cor.order_revenue, 0.0)"
                with_prefix = f"WITH {rev_cte}"
            else:
                rev_join = ""
                rev_expr = "o.payment_total"
                with_prefix = ""

            totals = db.execute(
                text(f"""
                    {with_prefix}
                    SELECT COUNT(*)::int AS total_orders,
                           COALESCE(SUM({rev_expr}), 0.0)::float AS total_revenue,
                           COALESCE(AVG({rev_expr}), 0.0)::float AS average_order_value
                    FROM mv_order_fact_summary o
                    {rev_join}
                    {where_rev}
                """),
                params_rev,
            ).fetchone()._mapping

            monthly_rows = db.execute(
                text(f"""
                    {with_prefix}
                    SELECT to_char(date_trunc('month', o.order_purchase_timestamp AT TIME ZONE 'UTC'), 'YYYY-MM') AS year_month,
                           EXTRACT(YEAR FROM o.order_purchase_timestamp AT TIME ZONE 'UTC')::int AS year,
                           COUNT(*)::int AS orders_count,
                           COALESCE(SUM({rev_expr}), 0.0)::float AS revenue,
                           COALESCE(AVG({rev_expr}), 0.0)::float AS avg_order_value
                    FROM mv_order_fact_summary o
                    {rev_join}
                    {where_rev}
                    GROUP BY 1, 2
                    ORDER BY 1
                """),
                params_rev,
            ).fetchall()

            daily_rows = db.execute(
                text(f"""
                    {with_prefix}
                    SELECT to_char(DATE(o.order_purchase_timestamp AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
                           COUNT(*)::int AS orders_count,
                           COALESCE(SUM({rev_expr}), 0.0)::float AS revenue
                    FROM mv_order_fact_summary o
                    {rev_join}
                    {where_rev}
                    GROUP BY 1
                    ORDER BY 1
                """),
                params_rev,
            ).fetchall()

            cat_filter_sql = "AND COALESCE(pc.product_category_name_english, 'uncategorized') = :category" if filters.category else ""
            cat_rows = db.execute(
                text(f"""
                    SELECT COALESCE(pc.product_category_name_english, 'uncategorized') AS category,
                           COUNT(*)::int AS items_sold,
                           COUNT(DISTINCT oi.order_id)::int AS orders_count,
                           SUM(oi.price)::float AS revenue,
                           AVG(oi.price)::float AS avg_price
                    FROM mv_order_fact_summary o
                    JOIN order_items oi ON oi.order_id = o.order_id
                    JOIN products p ON oi.product_id = p.product_id
                    LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                    {where_rev}
                    {cat_filter_sql}
                    GROUP BY 1
                    ORDER BY revenue DESC
                    LIMIT 20
                """),
                params_rev,
            ).fetchall()

            state_rows = db.execute(
                text(f"""
                    {with_prefix}
                    SELECT o.customer_state AS state,
                           COUNT(*)::int AS orders_count,
                           COUNT(DISTINCT o.customer_unique_id)::int AS unique_customers,
                           COALESCE(SUM({rev_expr}), 0.0)::float AS revenue,
                           COALESCE(AVG({rev_expr}), 0.0)::float AS avg_order_value
                    FROM mv_order_fact_summary o
                    {rev_join}
                    {where_rev}
                    GROUP BY o.customer_state
                    ORDER BY revenue DESC
                """),
                params_rev,
            ).fetchall()

            payment_rows = db.execute(
                text(f"""
                    SELECT p.payment_type,
                           COUNT(*)::int AS transactions,
                           COUNT(DISTINCT p.order_id)::int AS orders_count,
                           SUM(p.payment_value)::float AS total_value,
                           AVG(p.payment_installments)::float AS avg_installments
                    FROM mv_order_fact_summary o
                    JOIN payments p ON p.order_id = o.order_id
                    {where_rev}
                    GROUP BY p.payment_type
                    ORDER BY total_value DESC
                """),
                params_rev,
            ).fetchall()

            status_rows = db.execute(
                text(f"""
                    SELECT o.order_status,
                           COUNT(*)::int AS orders_count,
                           COALESCE(SUM(o.payment_total), 0.0)::float AS payment_total
                    FROM mv_order_fact_summary o
                    {where_all}
                    GROUP BY o.order_status
                    ORDER BY orders_count DESC
                """),
                params_all,
            ).fetchall()
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError() from exc

        return SalesOverviewResponse(
            filters=_echo_filters(filters, filters.order_status or "delivered", note),
            total_revenue=round(float(totals["total_revenue"]), 2),
            total_orders=int(totals["total_orders"]),
            average_order_value=round(float(totals["average_order_value"]), 2),
            monthly_sales=[
                MonthlySalesPoint(
                    year_month=r._mapping["year_month"],
                    year=int(r._mapping["year"]),
                    orders_count=int(r._mapping["orders_count"]),
                    revenue=round(float(r._mapping["revenue"]), 2),
                    avg_order_value=round(float(r._mapping["avg_order_value"]), 2),
                )
                for r in monthly_rows
            ],
            daily_sales=[
                DailySalesPoint(
                    date=r._mapping["date"],
                    orders_count=int(r._mapping["orders_count"]),
                    revenue=round(float(r._mapping["revenue"]), 2),
                )
                for r in daily_rows
            ],
            category_revenue=[
                CategoryRevenuePoint(
                    category=r._mapping["category"],
                    items_sold=int(r._mapping["items_sold"]),
                    orders_count=int(r._mapping["orders_count"]),
                    revenue=round(float(r._mapping["revenue"]), 2),
                    avg_price=round(float(r._mapping["avg_price"]), 2),
                )
                for r in cat_rows
            ],
            state_revenue=[
                StateRevenuePoint(
                    state=r._mapping["state"],
                    orders_count=int(r._mapping["orders_count"]),
                    unique_customers=int(r._mapping["unique_customers"]),
                    revenue=round(float(r._mapping["revenue"]), 2),
                    avg_order_value=round(float(r._mapping["avg_order_value"]), 2),
                )
                for r in state_rows
            ],
            payment_methods=[
                PaymentMethodPoint(
                    payment_type=r._mapping["payment_type"],
                    transactions=int(r._mapping["transactions"]),
                    orders_count=int(r._mapping["orders_count"]),
                    total_value=round(float(r._mapping["total_value"]), 2),
                    avg_installments=round(float(r._mapping["avg_installments"]), 2),
                )
                for r in payment_rows
            ],
            order_status_distribution=[
                OrderStatusPoint(
                    order_status=r._mapping["order_status"],
                    orders_count=int(r._mapping["orders_count"]),
                    payment_total=round(float(r._mapping["payment_total"]), 2),
                )
                for r in status_rows
            ],
        )

    return analytics_cache.get_or_compute(
        key,
        _compute,
        use_cache=allow_cache,
        cache_if=lambda res: res.total_orders > 0 or len(res.order_status_distribution) > 0,
    )


def get_customers_overview(
    db: Session,
    filters: GlobalFilterParams,
    page: int = 1,
    page_size: int = 20,
    search: str | None = None,
    use_cache: bool = True,
) -> CustomersOverviewResponse:
    allow_cache = use_cache and isinstance(db, Session)
    key = _cache_key("customers", filters, {"page": page, "page_size": page_size, "search": search or ""})

    def _compute() -> CustomersOverviewResponse:
        try:
            where_rev, params_rev, note = _build_mv_filter_sql(filters, enforce_delivered_default=True)

            if filters.category:
                rev_cte = _cat_order_rev_cte()
                rev_join = "LEFT JOIN cat_order_rev cor ON o.order_id = cor.order_id"
                rev_expr = "COALESCE(cor.order_revenue, 0.0)"
                with_prefix = f"WITH {rev_cte},"
            else:
                rev_join = ""
                rev_expr = "o.payment_total"
                with_prefix = "WITH"

            summary_row = db.execute(
                text(f"""
                    {with_prefix} cust_agg AS (
                        SELECT o.customer_unique_id,
                               COUNT(*)::int AS orders_count,
                               COALESCE(SUM({rev_expr}), 0.0)::float AS total_spend
                        FROM mv_order_fact_summary o
                        {rev_join}
                        {where_rev}
                        GROUP BY o.customer_unique_id
                    )
                    SELECT
                        COUNT(*)::int AS total_customers,
                        COALESCE(SUM(CASE WHEN orders_count > 1 THEN 1 ELSE 0 END), 0)::int AS repeat_customers,
                        COALESCE(SUM(CASE WHEN orders_count = 1 THEN 1 ELSE 0 END), 0)::int AS one_time_customers,
                        COALESCE(AVG(orders_count), 0.0)::float AS avg_purchase_frequency,
                        COALESCE(AVG(total_spend), 0.0)::float AS avg_customer_spend,
                        COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY total_spend), 0.0)::float AS median_customer_spend
                    FROM cust_agg
                """),
                params_rev,
            ).fetchone()._mapping

            freq_rows = db.execute(
                text(f"""
                    WITH cust_agg AS (
                        SELECT o.customer_unique_id, COUNT(*)::int AS orders_placed
                        FROM mv_order_fact_summary o
                        {where_rev}
                        GROUP BY o.customer_unique_id
                    )
                    SELECT orders_placed, COUNT(*)::int AS customers_count
                    FROM cust_agg
                    GROUP BY orders_placed
                    ORDER BY orders_placed
                """),
                params_rev,
            ).fetchall()

            state_rows = db.execute(
                text(f"""
                    {with_prefix} base AS (
                        SELECT o.customer_state, o.customer_unique_id, {rev_expr} AS rev
                        FROM mv_order_fact_summary o
                        {rev_join}
                        {where_rev}
                    )
                    SELECT customer_state AS state,
                           COUNT(*)::int AS orders_count,
                           COUNT(DISTINCT customer_unique_id)::int AS unique_customers,
                           COALESCE(SUM(rev), 0.0)::float AS revenue,
                           COALESCE(AVG(rev), 0.0)::float AS avg_order_value
                    FROM base
                    GROUP BY customer_state
                    ORDER BY unique_customers DESC
                """),
                params_rev,
            ).fetchall()

            search_clause = ""
            list_params = {**params_rev, "limit": page_size, "offset": (page - 1) * page_size}
            if search and search.strip():
                search_clause = "HAVING o.customer_unique_id ILIKE :search_q OR MAX(o.customer_city) ILIKE :search_q"
                list_params["search_q"] = f"%{search.strip()}%"

            total_filtered_customers = int(
                db.execute(
                    text(f"""
                        SELECT COUNT(*) FROM (
                            SELECT o.customer_unique_id
                            FROM mv_order_fact_summary o
                            {where_rev}
                            GROUP BY o.customer_unique_id
                            {search_clause}
                        ) sub
                    """),
                    list_params,
                ).scalar_one()
            )

            cust_rows = db.execute(
                text(f"""
                    {with_prefix} dummy AS (SELECT 1)
                    SELECT o.customer_unique_id,
                           MAX(o.customer_city) AS customer_city,
                           MAX(o.customer_state) AS customer_state,
                           COUNT(*)::int AS orders_count,
                           COALESCE(SUM({rev_expr}), 0.0)::float AS total_spend,
                           COALESCE(AVG({rev_expr}), 0.0)::float AS avg_order_value,
                           MIN(o.order_purchase_timestamp) AS first_purchase_at,
                           MAX(o.order_purchase_timestamp) AS last_purchase_at
                    FROM mv_order_fact_summary o
                    {rev_join}
                    {where_rev}
                    GROUP BY o.customer_unique_id
                    {search_clause}
                    ORDER BY total_spend DESC
                    LIMIT :limit OFFSET :offset
                """),
                list_params,
            ).fetchall()
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError() from exc

        total_cust = int(summary_row["total_customers"])
        repeat_cust = int(summary_row["repeat_customers"])
        repeat_pct = round((repeat_cust / total_cust * 100.0), 2) if total_cust > 0 else 0.0
        total_pages = max(1, math.ceil(total_filtered_customers / page_size))

        return CustomersOverviewResponse(
            filters=_echo_filters(filters, filters.order_status or "delivered", note),
            total_customers=total_cust,
            repeat_customers=repeat_cust,
            one_time_customers=int(summary_row["one_time_customers"]),
            repeat_customer_pct=repeat_pct,
            avg_purchase_frequency=round(float(summary_row["avg_purchase_frequency"]), 4),
            avg_customer_spend=round(float(summary_row["avg_customer_spend"]), 2),
            median_customer_spend=round(float(summary_row["median_customer_spend"]), 2),
            purchase_frequency_distribution=[
                FrequencyBucketPoint(
                    orders_placed=int(r._mapping["orders_placed"]),
                    customers_count=int(r._mapping["customers_count"]),
                )
                for r in freq_rows
            ],
            state_distribution=[
                StateRevenuePoint(
                    state=r._mapping["state"],
                    orders_count=int(r._mapping["orders_count"]),
                    unique_customers=int(r._mapping["unique_customers"]),
                    revenue=round(float(r._mapping["revenue"]), 2),
                    avg_order_value=round(float(r._mapping["avg_order_value"]), 2),
                )
                for r in state_rows
            ],
            pagination=PaginationMeta(
                page=page,
                page_size=page_size,
                total_items=total_filtered_customers,
                total_pages=total_pages,
            ),
            customers=[
                CustomerSummaryRow(
                    customer_unique_id=r._mapping["customer_unique_id"],
                    customer_city=r._mapping["customer_city"],
                    customer_state=r._mapping["customer_state"],
                    orders_count=int(r._mapping["orders_count"]),
                    total_spend=round(float(r._mapping["total_spend"]), 2),
                    avg_order_value=round(float(r._mapping["avg_order_value"]), 2),
                    first_purchase_at=r._mapping["first_purchase_at"].isoformat(),
                    last_purchase_at=r._mapping["last_purchase_at"].isoformat(),
                )
                for r in cust_rows
            ],
        )

    return analytics_cache.get_or_compute(
        key,
        _compute,
        use_cache=allow_cache,
        cache_if=lambda res: res.total_customers > 0,
    )


def get_products_overview(
    db: Session,
    filters: GlobalFilterParams,
    page: int = 1,
    page_size: int = 20,
    sort_by: str = "revenue",
    search: str | None = None,
    use_cache: bool = True,
) -> ProductsOverviewResponse:
    sort_sql_map = {
        "revenue": "total_revenue DESC",
        "units": "units_sold DESC",
        "price": "avg_price DESC",
        "review": "avg_review_score DESC NULLS LAST",
    }
    order_by_sql = sort_sql_map.get(sort_by, "total_revenue DESC")
    allow_cache = use_cache and isinstance(db, Session)
    key = _cache_key(
        "products",
        filters,
        {"page": page, "page_size": page_size, "sort_by": sort_by, "search": search or ""},
    )

    def _compute() -> ProductsOverviewResponse:
        try:
            where_rev, params_rev, note = _build_mv_filter_sql(filters, enforce_delivered_default=True)
            cat_filter_sql = "AND COALESCE(pc.product_category_name_english, 'uncategorized') = :category" if filters.category else ""

            totals = db.execute(
                text(f"""
                    SELECT COUNT(DISTINCT oi.product_id)::int AS total_distinct_products,
                           COUNT(*)::int AS total_units_sold,
                           COALESCE(SUM(oi.price), 0.0)::float AS total_product_revenue
                    FROM mv_order_fact_summary o
                    JOIN order_items oi ON oi.order_id = o.order_id
                    JOIN products p ON oi.product_id = p.product_id
                    LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                    {where_rev}
                    {cat_filter_sql}
                """),
                params_rev,
            ).fetchone()._mapping

            cat_rows = db.execute(
                text(f"""
                    SELECT COALESCE(pc.product_category_name_english, 'uncategorized') AS category,
                           COUNT(*)::int AS items_sold,
                           COUNT(DISTINCT oi.order_id)::int AS orders_count,
                           SUM(oi.price)::float AS revenue,
                           AVG(oi.price)::float AS avg_price
                    FROM mv_order_fact_summary o
                    JOIN order_items oi ON oi.order_id = o.order_id
                    JOIN products p ON oi.product_id = p.product_id
                    LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                    {where_rev}
                    {cat_filter_sql}
                    GROUP BY 1
                    ORDER BY revenue DESC
                """),
                params_rev,
            ).fetchall()

            search_sql = ""
            prod_params = {**params_rev, "limit": page_size, "offset": (page - 1) * page_size}
            if search and search.strip():
                search_sql = (
                    "AND (oi.product_id ILIKE :search_q OR "
                    "COALESCE(pc.product_category_name_english, 'uncategorized') ILIKE :search_q)"
                )
                prod_params["search_q"] = f"%{search.strip()}%"

            total_matching = int(
                db.execute(
                    text(f"""
                        SELECT COUNT(DISTINCT oi.product_id)::int
                        FROM mv_order_fact_summary o
                        JOIN order_items oi ON oi.order_id = o.order_id
                        JOIN products p ON oi.product_id = p.product_id
                        LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                        {where_rev}
                        {cat_filter_sql} {search_sql}
                    """),
                    prod_params,
                ).scalar_one()
            )

            prod_rows = db.execute(
                text(f"""
                    SELECT oi.product_id,
                           COALESCE(pc.product_category_name_english, 'uncategorized') AS category,
                           COUNT(*)::int AS units_sold,
                           COUNT(DISTINCT oi.order_id)::int AS orders_count,
                           SUM(oi.price)::float AS total_revenue,
                           AVG(oi.price)::float AS avg_price,
                           AVG(o.avg_review_score)::float AS avg_review_score
                    FROM mv_order_fact_summary o
                    JOIN order_items oi ON oi.order_id = o.order_id
                    JOIN products p ON oi.product_id = p.product_id
                    LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                    {where_rev}
                    {cat_filter_sql} {search_sql}
                    GROUP BY oi.product_id, 2
                    ORDER BY {order_by_sql}
                    LIMIT :limit OFFSET :offset
                """),
                prod_params,
            ).fetchall()
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError() from exc

        total_pages = max(1, math.ceil(total_matching / page_size))
        return ProductsOverviewResponse(
            filters=_echo_filters(filters, filters.order_status or "delivered", note),
            total_distinct_products=int(totals["total_distinct_products"]),
            total_units_sold=int(totals["total_units_sold"]),
            total_product_revenue=round(float(totals["total_product_revenue"]), 2),
            category_performance=[
                CategoryRevenuePoint(
                    category=r._mapping["category"],
                    items_sold=int(r._mapping["items_sold"]),
                    orders_count=int(r._mapping["orders_count"]),
                    revenue=round(float(r._mapping["revenue"]), 2),
                    avg_price=round(float(r._mapping["avg_price"]), 2),
                )
                for r in cat_rows
            ],
            pagination=PaginationMeta(
                page=page,
                page_size=page_size,
                total_items=total_matching,
                total_pages=total_pages,
            ),
            products=[
                ProductPerformanceRow(
                    product_id=r._mapping["product_id"],
                    category=r._mapping["category"],
                    units_sold=int(r._mapping["units_sold"]),
                    orders_count=int(r._mapping["orders_count"]),
                    total_revenue=round(float(r._mapping["total_revenue"]), 2),
                    avg_price=round(float(r._mapping["avg_price"]), 2),
                    avg_review_score=_round_opt(r._mapping["avg_review_score"], 2),
                )
                for r in prod_rows
            ],
        )

    return analytics_cache.get_or_compute(
        key,
        _compute,
        use_cache=allow_cache,
        cache_if=lambda res: res.total_units_sold > 0,
    )


def get_delivery_overview(db: Session, filters: GlobalFilterParams, use_cache: bool = True) -> DeliveryOverviewResponse:
    allow_cache = use_cache and isinstance(db, Session)
    key = _cache_key("delivery", filters)

    def _compute() -> DeliveryOverviewResponse:
        try:
            where_rev, params_rev, note = _build_mv_filter_sql(filters, enforce_delivered_default=True)
            no_status = filters.model_copy(update={"order_status": None})
            where_all, params_all, _ = _build_mv_filter_sql(no_status, enforce_delivered_default=False)

            summary_row = db.execute(
                text(f"""
                    SELECT
                        COUNT(o.delivery_days)::int AS evaluated_orders,
                        AVG(o.delivery_days)::float AS avg_delivery_days,
                        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY o.delivery_days)::float AS median_delivery_days,
                        AVG(o.estimated_days)::float AS avg_estimated_days,
                        AVG(o.delay_days)::float AS avg_diff_days,
                        COALESCE(SUM(CASE WHEN o.delay_days > 0 THEN 1 ELSE 0 END), 0)::int AS late_orders_count,
                        AVG(CASE WHEN o.delivery_days IS NOT NULL THEN CASE WHEN o.delay_days > 0 THEN 1.0 ELSE 0.0 END END)::float * 100.0 AS late_delivery_pct
                    FROM mv_order_fact_summary o
                    {where_rev}
                """),
                params_rev,
            ).fetchone()._mapping

            state_rows = db.execute(
                text(f"""
                    SELECT o.customer_state AS state,
                           COUNT(*)::int AS orders_count,
                           AVG(o.delivery_days)::float AS avg_delivery_days,
                           AVG(o.estimated_days)::float AS avg_estimated_days,
                           AVG(CASE WHEN o.delivery_days IS NOT NULL THEN CASE WHEN o.delay_days > 0 THEN 1.0 ELSE 0.0 END END)::float * 100.0 AS late_delivery_pct
                    FROM mv_order_fact_summary o
                    {where_rev}
                    GROUP BY o.customer_state
                    ORDER BY orders_count DESC
                """),
                params_rev,
            ).fetchall()

            bucket_rows = db.execute(
                text(f"""
                    SELECT
                        CASE
                            WHEN o.delay_days <= -7 THEN '1. Early (>7d)'
                            WHEN o.delay_days <= 0 THEN '2. On Time (0-7d early)'
                            WHEN o.delay_days <= 3 THEN '3. Late 1-3d'
                            WHEN o.delay_days <= 7 THEN '4. Late 4-7d'
                            ELSE '5. Very Late (>7d)'
                        END AS delay_bucket,
                        COUNT(*)::int AS orders_count
                    FROM mv_order_fact_summary o
                    {where_rev}
                      {"AND" if where_rev else "WHERE"} o.delay_days IS NOT NULL
                    GROUP BY 1
                    ORDER BY 1
                """),
                params_rev,
            ).fetchall()

            status_rows = db.execute(
                text(f"""
                    SELECT o.order_status,
                           COUNT(*)::int AS orders_count,
                           COALESCE(SUM(o.payment_total), 0.0)::float AS payment_total
                    FROM mv_order_fact_summary o
                    {where_all}
                    GROUP BY o.order_status
                    ORDER BY orders_count DESC
                """),
                params_all,
            ).fetchall()
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError() from exc

        return DeliveryOverviewResponse(
            filters=_echo_filters(filters, filters.order_status or "delivered", note),
            summary=DeliveryPerformanceSummary(
                evaluated_orders=int(summary_row["evaluated_orders"]),
                avg_delivery_days=_round_opt(summary_row["avg_delivery_days"], 2),
                median_delivery_days=_round_opt(summary_row["median_delivery_days"], 2),
                avg_estimated_days=_round_opt(summary_row["avg_estimated_days"], 2),
                late_orders_count=int(summary_row["late_orders_count"]),
                late_delivery_pct=_round_opt(summary_row["late_delivery_pct"], 2),
            ),
            estimated_vs_actual_avg_diff_days=_round_opt(summary_row["avg_diff_days"], 2),
            state_performance=[
                StateDeliveryRow(
                    state=r._mapping["state"],
                    orders_count=int(r._mapping["orders_count"]),
                    avg_delivery_days=_round_opt(r._mapping["avg_delivery_days"], 2),
                    avg_estimated_days=_round_opt(r._mapping["avg_estimated_days"], 2),
                    late_delivery_pct=_round_opt(r._mapping["late_delivery_pct"], 2),
                )
                for r in state_rows
            ],
            delay_distribution=[
                DelayDistributionPoint(
                    delay_bucket=r._mapping["delay_bucket"],
                    orders_count=int(r._mapping["orders_count"]),
                )
                for r in bucket_rows
            ],
            order_status_distribution=[
                OrderStatusPoint(
                    order_status=r._mapping["order_status"],
                    orders_count=int(r._mapping["orders_count"]),
                    payment_total=round(float(r._mapping["payment_total"]), 2),
                )
                for r in status_rows
            ],
        )

    return analytics_cache.get_or_compute(
        key,
        _compute,
        use_cache=allow_cache,
        cache_if=lambda res: res.summary.evaluated_orders > 0 or len(res.order_status_distribution) > 0,
    )


def get_reviews_overview(db: Session, filters: GlobalFilterParams, use_cache: bool = True) -> ReviewsOverviewResponse:
    allow_cache = use_cache and isinstance(db, Session)
    key = _cache_key("reviews", filters)

    def _compute() -> ReviewsOverviewResponse:
        try:
            where_rev, params_rev, note = _build_mv_filter_sql(filters, enforce_delivered_default=False)

            summary = db.execute(
                text(f"""
                    SELECT COUNT(*)::int AS total_reviews,
                           AVG(r.review_score)::float AS average_review_score
                    FROM reviews r
                    JOIN mv_order_fact_summary o ON r.order_id = o.order_id
                    {where_rev}
                """),
                params_rev,
            ).fetchone()._mapping

            dist_rows = db.execute(
                text(f"""
                    SELECT r.review_score::int AS review_score,
                           COUNT(*)::int AS review_count
                    FROM reviews r
                    JOIN mv_order_fact_summary o ON r.order_id = o.order_id
                    {where_rev}
                    GROUP BY r.review_score
                    ORDER BY r.review_score
                """),
                params_rev,
            ).fetchall()

            delay_where, delay_params, _ = _build_mv_filter_sql(filters, enforce_delivered_default=True)
            delay_rows = db.execute(
                text(f"""
                    SELECT
                        CASE
                            WHEN o.delay_days <= -7 THEN '1. Early (>7d)'
                            WHEN o.delay_days <= 0 THEN '2. On Time (0-7d early)'
                            WHEN o.delay_days <= 3 THEN '3. Late 1-3d'
                            WHEN o.delay_days <= 7 THEN '4. Late 4-7d'
                            ELSE '5. Very Late (>7d)'
                        END AS delivery_bucket,
                        COUNT(*)::int AS orders_count,
                        AVG(o.avg_review_score)::float AS avg_review_score
                    FROM mv_order_fact_summary o
                    {delay_where}
                      {"AND" if delay_where else "WHERE"} o.delay_days IS NOT NULL
                      AND o.avg_review_score IS NOT NULL
                    GROUP BY 1
                    ORDER BY 1
                """),
                delay_params,
            ).fetchall()

            cat_filter_sql = "AND COALESCE(pc.product_category_name_english, 'uncategorized') = :category" if filters.category else ""
            cat_rows = db.execute(
                text(f"""
                    WITH order_cat AS (
                        SELECT DISTINCT oi.order_id,
                               COALESCE(pc.product_category_name_english, 'uncategorized') AS category
                        FROM order_items oi
                        JOIN products p ON oi.product_id = p.product_id
                        LEFT JOIN product_categories pc ON p.product_category_name = pc.product_category_name
                        WHERE 1=1 {cat_filter_sql}
                    )
                    SELECT oc.category,
                           COUNT(*)::int AS review_count,
                           AVG(r.review_score)::float AS avg_review_score
                    FROM reviews r
                    JOIN mv_order_fact_summary o ON r.order_id = o.order_id
                    JOIN order_cat oc ON o.order_id = oc.order_id
                    {where_rev}
                    GROUP BY oc.category
                    ORDER BY review_count DESC
                    LIMIT 25
                """),
                params_rev,
            ).fetchall()
        except SQLAlchemyError as exc:
            raise DatabaseUnavailableError() from exc

        total_rev = int(summary["total_reviews"])
        return ReviewsOverviewResponse(
            filters=_echo_filters(filters, filters.order_status or "all", note),
            total_reviews=total_rev,
            average_review_score=_round_opt(summary["average_review_score"], 3),
            review_distribution=[
                ReviewScoreCount(
                    review_score=int(r._mapping["review_score"]),
                    review_count=int(r._mapping["review_count"]),
                    share_pct=round(int(r._mapping["review_count"]) / total_rev * 100.0, 2) if total_rev > 0 else 0.0,
                )
                for r in dist_rows
            ],
            delay_vs_review=[
                DelayVsReviewPoint(
                    delivery_bucket=r._mapping["delivery_bucket"],
                    orders_count=int(r._mapping["orders_count"]),
                    avg_review_score=round(float(r._mapping["avg_review_score"]), 2),
                )
                for r in delay_rows
            ],
            category_reviews=[
                CategoryReviewPoint(
                    category=r._mapping["category"],
                    review_count=int(r._mapping["review_count"]),
                    avg_review_score=round(float(r._mapping["avg_review_score"]), 2),
                )
                for r in cat_rows
            ],
        )

    return analytics_cache.get_or_compute(
        key,
        _compute,
        use_cache=allow_cache,
        cache_if=lambda res: res.total_reviews > 0,
    )
