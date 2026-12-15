"""Validated, transactional load of the Olist marketing funnel CSVs (used by the CLI script and the API)."""

from __future__ import annotations

import hashlib
import io
import json
from datetime import datetime, timezone
from typing import Any

import pandas as pd
from sqlalchemy import text
from sqlalchemy.engine import Engine

from app.core.exceptions import DomainValidationError

LEADS_COLUMNS = ["mql_id", "first_contact_date", "landing_page_id", "origin"]
DEALS_COLUMNS = [
    "mql_id", "seller_id", "sdr_id", "sr_id", "won_date", "business_segment", "lead_type",
    "lead_behaviour_profile", "has_company", "has_gtin", "average_stock", "business_type",
    "declared_product_catalog_size", "declared_monthly_revenue",
]
MAX_ROWS = 500_000


def _bool(series: pd.Series) -> pd.Series:
    mapped = series.map({True: True, False: False, "True": True, "False": False, "true": True, "false": False})
    return mapped.astype(object).where(mapped.notna(), None)


def _read(raw: bytes, name: str, required: list[str]) -> pd.DataFrame:
    try:
        df = pd.read_csv(io.BytesIO(raw))
    except Exception as exc:  # noqa: BLE001 - surface any parse problem as a validation error
        raise DomainValidationError(f"{name}: could not be read as CSV.") from exc
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise DomainValidationError(f"{name}: missing required columns: {', '.join(missing)}.")
    if len(df) == 0:
        raise DomainValidationError(f"{name}: file has no rows.")
    if len(df) > MAX_ROWS:
        raise DomainValidationError(f"{name}: too many rows (limit {MAX_ROWS}).")
    return df[required].copy()


def _clean(df: pd.DataFrame) -> list[dict[str, Any]]:
    return [{k: (None if pd.isna(v) else v) for k, v in row.items()} for row in df.to_dict("records")]


def _bulk_insert(conn, table: str, columns: list[str], rows: list[dict[str, Any]], chunk: int = 1000) -> None:
    """Insert rows with multi-row VALUES statements (one round trip per chunk, not per row).

    Matters on remote databases: row-by-row executemany takes minutes across regions.
    """
    cols = ", ".join(columns)
    for start in range(0, len(rows), chunk):
        part = rows[start:start + chunk]
        params: dict[str, Any] = {}
        tuples = []
        for i, row in enumerate(part):
            names = []
            for c in columns:
                key = f"{c}_{i}"
                params[key] = row[c]
                names.append(f":{key}")
            tuples.append("(" + ", ".join(names) + ")")
        conn.execute(text(f"INSERT INTO {table} ({cols}) VALUES " + ", ".join(tuples)), params)


def load_funnel_bytes(engine: Engine, leads_bytes: bytes, deals_bytes: bytes, source: str) -> dict[str, Any]:
    leads = _read(leads_bytes, "leads file", LEADS_COLUMNS)
    deals = _read(deals_bytes, "closed deals file", DEALS_COLUMNS)

    if not leads["mql_id"].is_unique:
        raise DomainValidationError("leads file: duplicate mql_id values.")
    if not deals["mql_id"].is_unique or not deals["seller_id"].is_unique:
        raise DomainValidationError("closed deals file: duplicate mql_id or seller_id values.")
    orphans = int((~deals["mql_id"].isin(leads["mql_id"])).sum())
    if orphans:
        raise DomainValidationError(f"closed deals file: {orphans} rows reference an unknown mql_id.")
    for col in ("mql_id", "landing_page_id"):
        if leads[col].isna().any():
            raise DomainValidationError(f"leads file: blank values in required column {col}.")
    for col in ("seller_id", "sdr_id", "sr_id", "won_date"):
        if deals[col].isna().any():
            raise DomainValidationError(f"closed deals file: blank values in required column {col}.")

    try:
        leads["first_contact_date"] = pd.to_datetime(leads["first_contact_date"], utc=True)
        deals["won_date"] = pd.to_datetime(deals["won_date"], utc=True)
    except Exception as exc:  # noqa: BLE001
        raise DomainValidationError("Date columns contain unparseable values.") from exc
    for col in ("has_company", "has_gtin"):
        deals[col] = _bool(deals[col])
    deals["declared_monthly_revenue"] = pd.to_numeric(deals["declared_monthly_revenue"], errors="coerce")
    deals["declared_product_catalog_size"] = pd.to_numeric(deals["declared_product_catalog_size"], errors="coerce")

    digest = hashlib.sha256(leads_bytes + b"\0" + deals_bytes).hexdigest()

    with engine.begin() as conn:
        conn.execute(text("DELETE FROM closed_deals"))
        conn.execute(text("DELETE FROM marketing_leads"))
        _bulk_insert(conn, "marketing_leads",
                     ["mql_id", "first_contact_date", "landing_page_id", "origin"], _clean(leads))
        _bulk_insert(conn, "closed_deals",
                     ["mql_id", "seller_id", "sdr_id", "sr_id", "won_date", "business_segment", "lead_type",
                      "lead_behaviour_profile", "has_company", "has_gtin", "average_stock", "business_type",
                      "declared_product_catalog_size", "declared_monthly_revenue"], _clean(deals))
        n_leads = conn.execute(text("SELECT COUNT(*) FROM marketing_leads")).scalar_one()
        n_deals = conn.execute(text("SELECT COUNT(*) FROM closed_deals")).scalar_one()
        if n_leads != len(leads) or n_deals != len(deals):
            raise RuntimeError(f"row-count mismatch after load: {n_leads}/{n_deals} vs {len(leads)}/{len(deals)}")
        report = {
            "leads_loaded": int(n_leads),
            "closed_deals_loaded": int(n_deals),
            "leads_blank_origin": int(leads["origin"].isna().sum()),
            "source": source,
        }
        conn.execute(
            text("INSERT INTO data_import_history (dataset_source, import_hash, imported_at, status, "
                 "total_raw_records, total_cleaned_records, records_removed, quality_report_json) "
                 "VALUES (:src, :h, :ts, 'success', :raw, :clean, 0, CAST(:rep AS JSONB)) "
                 "ON CONFLICT (import_hash) DO UPDATE SET imported_at = EXCLUDED.imported_at, "
                 "status = 'success', quality_report_json = EXCLUDED.quality_report_json"),
            {
                "src": f"marketing_funnel:{source}"[:255],
                "h": digest,
                "ts": datetime.now(timezone.utc),
                "raw": len(leads) + len(deals),
                "clean": int(n_leads) + int(n_deals),
                "rep": json.dumps(report),
            },
        )
    return {"marketing_leads": int(n_leads), "closed_deals": int(n_deals), "import_hash": digest}
