"""Downloadable exports (CSV, Excel, PDF) built from the same service functions the dashboard uses."""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Callable, Literal

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Font
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.api.deps import parse_global_filters
from app.core.exceptions import DomainValidationError
from app.database import get_db
from app.schemas.common import GlobalFilterParams
from app.services.analytics_service import get_dashboard_summary, get_sales_overview
from app.services.kpi_audit import run_kpi_audit
from app.services.marketing_service import get_marketing_funnel

router = APIRouter(prefix="/export", tags=["Exports"])

Fmt = Literal["csv", "xlsx", "pdf"]
Table_ = tuple[list[str], list[list[object]]]  # header, rows


def _cell(v: object) -> object:
    return "" if v is None else v  # blank, never 0, for unavailable values


def _dataset(name: str, db: Session, filters: GlobalFilterParams) -> tuple[str, Table_]:
    if name == "kpis":
        d = get_dashboard_summary(db, filters)
        dp = d.delivery_performance
        rows = [
            ["Total revenue (BRL)", d.total_revenue], ["Orders (revenue scope)", d.total_orders],
            ["Orders (all statuses)", d.total_all_status_orders], ["Unique customers", d.total_customers],
            ["Average order value (BRL)", d.average_order_value], ["Average review score", d.average_review_score],
            ["Evaluated deliveries", dp.evaluated_orders], ["Median delivery days", dp.median_delivery_days],
            ["Late deliveries", dp.late_orders_count], ["Late delivery %", dp.late_delivery_pct],
        ]
        return "KPI summary", (["Metric", "Value"], rows)
    if name == "monthly-sales":
        s = get_sales_overview(db, filters)
        hdr = list(type(s.monthly_sales[0]).model_fields) if s.monthly_sales else ["month", "revenue", "orders"]
        return "Monthly sales", (hdr, [[getattr(m, h) for h in hdr] for m in s.monthly_sales])
    if name == "category-revenue":
        s = get_sales_overview(db, filters)
        hdr = list(type(s.category_revenue[0]).model_fields) if s.category_revenue else ["category", "revenue"]
        return "Category revenue", (hdr, [[getattr(m, h) for h in hdr] for m in s.category_revenue])
    if name == "state-revenue":
        s = get_sales_overview(db, filters)
        hdr = list(type(s.state_revenue[0]).model_fields) if s.state_revenue else ["state", "revenue"]
        return "State revenue", (hdr, [[getattr(m, h) for h in hdr] for m in s.state_revenue])
    if name == "marketing-origin":
        f = get_marketing_funnel(db)
        return "Marketing funnel by origin", (
            ["origin", "leads", "closed_deals", "conversion_pct"],
            [[r.origin, r.leads, r.closed_deals, r.conversion_pct] for r in f.by_origin],
        )
    if name == "kpi-audit":
        a = run_kpi_audit(db)
        return "KPI audit", (
            ["metric", "dashboard_value", "independent_value", "status", "calculation"],
            [[c.metric, c.dashboard_value, c.independent_value, c.status, c.calculation] for c in a.checks],
        )
    raise DomainValidationError(f"Unknown dataset '{name}'.")


DATASETS = ["kpis", "monthly-sales", "category-revenue", "state-revenue", "marketing-origin", "kpi-audit"]


def _to_csv(header: list[str], rows: list[list[object]]) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    for r in rows:
        w.writerow([_cell(c) for c in r])
    return ("﻿" + buf.getvalue()).encode("utf-8")  # BOM so Excel opens UTF-8 correctly


def _to_xlsx(title: str, header: list[str], rows: list[list[object]]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = title[:31]
    ws.append(header)
    for c in ws[1]:
        c.font = Font(bold=True)
    for r in rows:
        ws.append([_cell(c) for c in r])
    for i, col in enumerate(ws.columns, start=1):
        width = max(len(str(c.value)) if c.value is not None else 0 for c in col)
        ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = min(max(10, width + 2), 60)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def _to_pdf(title: str, header: list[str], rows: list[list[object]]) -> bytes:
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=A4, title=f"OMNI-COMMERCE INTELLIGENCE - {title}")
    styles = getSampleStyleSheet()
    cell = styles["BodyText"]
    cell.fontSize = 8
    data = [[Paragraph(str(h), cell) for h in header]] + [
        [Paragraph(str(_cell(c)), cell) for c in r] for r in rows[:500]
    ]
    t = Table(data, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e2e8f0")),
        ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#94a3b8")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story = [
        Paragraph("OMNI-COMMERCE INTELLIGENCE", styles["Title"]),
        Paragraph(f"{title} - generated {datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC", styles["Normal"]),
        Spacer(1, 12), t,
    ]
    if len(rows) > 500:
        story += [Spacer(1, 8), Paragraph(f"Showing first 500 of {len(rows)} rows. Use CSV or Excel for all rows.", styles["Italic"])]
    doc.build(story)
    return out.getvalue()


MEDIA = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pdf": "application/pdf",
}


@router.get("/{dataset}.{fmt}", summary="Download a dataset as CSV, Excel or PDF")
def export_dataset(
    dataset: str,
    fmt: Fmt,
    filters: GlobalFilterParams = Depends(parse_global_filters),
    db: Session = Depends(get_db),
) -> Response:
    title, (header, rows) = _dataset(dataset, db, filters)
    builders: dict[str, Callable[[], bytes]] = {
        "csv": lambda: _to_csv(header, rows),
        "xlsx": lambda: _to_xlsx(title, header, rows),
        "pdf": lambda: _to_pdf(title, header, rows),
    }
    return Response(
        content=builders[fmt](),
        media_type=MEDIA[fmt],
        headers={"Content-Disposition": f'attachment; filename="{dataset}.{fmt}"'},
    )
