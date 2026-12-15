"""Marketing funnel analytics (Olist marketing qualified leads -> closed deals -> marketplace sales).

Honesty rules: blank source values are reported as "not recorded" (never as 0); a rate is ``None``
when its denominator is 0; declared revenue of exactly 0 in the source is treated as "not declared"
and excluded from revenue statistics (the count of such deals is reported separately).
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.exceptions import DatabaseUnavailableError

NOT_RECORDED = "not_recorded"


class OriginRow(BaseModel):
    origin: str
    leads: int
    closed_deals: int
    conversion_pct: float | None


class SegmentRow(BaseModel):
    business_segment: str
    closed_deals: int
    deals_with_declared_revenue: int
    median_declared_monthly_revenue: float | None


class MonthRow(BaseModel):
    month: str
    leads: int
    closed_deals: int


class MarketplaceLink(BaseModel):
    closed_deal_sellers: int
    sellers_found_in_marketplace: int
    coverage_pct: float | None
    delivered_item_revenue_of_matched_sellers: float | None


class FunnelResponse(BaseModel):
    total_leads: int
    total_closed_deals: int
    overall_conversion_pct: float | None
    days_to_close_median: float | None
    days_to_close_mean: float | None
    deals_with_valid_close_time: int
    deals_excluded_negative_close_time: int
    by_origin: list[OriginRow]
    by_segment: list[SegmentRow]
    monthly: list[MonthRow]
    marketplace_link: MarketplaceLink
    notes: list[str]


def _pct(num: int, den: int) -> float | None:
    return round(100.0 * num / den, 2) if den else None


def get_marketing_funnel(db: Session) -> FunnelResponse:
    try:
        totals = db.execute(
            text(
                "SELECT (SELECT COUNT(*) FROM marketing_leads)::int AS leads, "
                "(SELECT COUNT(*) FROM closed_deals)::int AS deals"
            )
        ).one()

        origin_rows = db.execute(
            text(
                f"""
                SELECT COALESCE(l.origin, '{NOT_RECORDED}') AS origin,
                       COUNT(*)::int AS leads,
                       COUNT(d.mql_id)::int AS deals
                FROM marketing_leads l LEFT JOIN closed_deals d ON d.mql_id = l.mql_id
                GROUP BY 1 ORDER BY leads DESC
                """
            )
        ).all()

        close = db.execute(
            text(
                """
                SELECT COUNT(*) FILTER (WHERE days >= 0)::int AS valid,
                       COUNT(*) FILTER (WHERE days < 0)::int AS negative,
                       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY days) FILTER (WHERE days >= 0)::float AS median,
                       AVG(days) FILTER (WHERE days >= 0)::float AS mean
                FROM (
                    SELECT EXTRACT(EPOCH FROM (d.won_date - l.first_contact_date)) / 86400.0 AS days
                    FROM closed_deals d JOIN marketing_leads l ON l.mql_id = d.mql_id
                ) t
                """
            )
        ).one()

        seg_rows = db.execute(
            text(
                f"""
                SELECT COALESCE(business_segment, '{NOT_RECORDED}') AS seg,
                       COUNT(*)::int AS deals,
                       COUNT(*) FILTER (WHERE declared_monthly_revenue > 0)::int AS with_rev,
                       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY declared_monthly_revenue)
                           FILTER (WHERE declared_monthly_revenue > 0)::float AS med_rev
                FROM closed_deals GROUP BY 1 ORDER BY deals DESC
                """
            )
        ).all()

        month_rows = db.execute(
            text(
                """
                WITH l AS (SELECT to_char(first_contact_date, 'YYYY-MM') AS m, COUNT(*) AS n
                           FROM marketing_leads GROUP BY 1),
                     d AS (SELECT to_char(won_date, 'YYYY-MM') AS m, COUNT(*) AS n
                           FROM closed_deals GROUP BY 1)
                SELECT COALESCE(l.m, d.m) AS month, COALESCE(l.n, 0)::int AS leads, COALESCE(d.n, 0)::int AS deals
                FROM l FULL JOIN d ON l.m = d.m ORDER BY 1
                """
            )
        ).all()

        link = db.execute(
            text(
                """
                SELECT COUNT(*)::int AS deal_sellers,
                       COUNT(s.seller_id)::int AS matched,
                       (SELECT SUM(oi.price)::float FROM order_items oi
                          JOIN orders o ON o.order_id = oi.order_id
                         WHERE o.order_status = 'delivered'
                           AND oi.seller_id IN (SELECT seller_id FROM closed_deals)) AS revenue
                FROM closed_deals d LEFT JOIN sellers s ON s.seller_id = d.seller_id
                """
            )
        ).one()
    except SQLAlchemyError as exc:
        raise DatabaseUnavailableError() from exc

    notes: list[str] = [
        "Source: Olist Marketing Funnel dataset (open data, CC BY-NC-SA 4.0). It is a separate extract from the "
        "orders data and is not guaranteed to cover the same sellers.",
        "Leads with a blank origin are shown as 'not_recorded'.",
    ]
    if link.deal_sellers and link.matched < link.deal_sellers:
        notes.append(
            f"Only {link.matched} of {link.deal_sellers} closed-deal sellers appear in the marketplace sellers "
            "table, so marketplace revenue below covers matched sellers only."
        )
    zero_declared = sum(r.deals - r.with_rev for r in seg_rows)
    if zero_declared:
        notes.append(
            f"{zero_declared} closed deals have a declared monthly revenue of 0 or blank in the source; they are "
            "treated as 'not declared' and excluded from revenue medians."
        )

    return FunnelResponse(
        total_leads=totals.leads,
        total_closed_deals=totals.deals,
        overall_conversion_pct=_pct(totals.deals, totals.leads),
        days_to_close_median=round(close.median, 1) if close.median is not None else None,
        days_to_close_mean=round(close.mean, 1) if close.mean is not None else None,
        deals_with_valid_close_time=close.valid,
        deals_excluded_negative_close_time=close.negative,
        by_origin=[
            OriginRow(origin=r.origin, leads=r.leads, closed_deals=r.deals, conversion_pct=_pct(r.deals, r.leads))
            for r in origin_rows
        ],
        by_segment=[
            SegmentRow(
                business_segment=r.seg,
                closed_deals=r.deals,
                deals_with_declared_revenue=r.with_rev,
                median_declared_monthly_revenue=round(r.med_rev, 2) if r.med_rev is not None else None,
            )
            for r in seg_rows
        ],
        monthly=[MonthRow(month=r.month, leads=r.leads, closed_deals=r.deals) for r in month_rows],
        marketplace_link=MarketplaceLink(
            closed_deal_sellers=link.deal_sellers,
            sellers_found_in_marketplace=link.matched,
            coverage_pct=_pct(link.matched, link.deal_sellers),
            delivered_item_revenue_of_matched_sellers=round(link.revenue, 2) if link.revenue is not None else None,
        ),
        notes=notes,
    )
