"""Load the Olist Marketing Funnel CSVs into the database (idempotent, validated).

Usage (DATABASE_URL or POSTGRES_* env vars select the target database):
    python scripts/load_marketing_funnel.py --dir ../datasets/raw

Expects olist_marketing_qualified_leads_dataset.csv and olist_closed_deals_dataset.csv in --dir.
The two tables are replaced inside one transaction, so a failed validation leaves existing data intact.
Missing values are stored as NULL, never as 0 or a placeholder.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd
from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import engine  # noqa: E402

LEADS_FILE = "olist_marketing_qualified_leads_dataset.csv"
DEALS_FILE = "olist_closed_deals_dataset.csv"


def _bool(series: pd.Series) -> pd.Series:
    mapped = series.map({True: True, False: False, "True": True, "False": False, "true": True, "false": False})
    return mapped.astype(object).where(mapped.notna(), None)


def load(directory: Path) -> dict[str, int]:
    leads = pd.read_csv(directory / LEADS_FILE)
    deals = pd.read_csv(directory / DEALS_FILE)

    # ---- validation (fail loudly rather than load bad data) ----
    if not leads["mql_id"].is_unique:
        raise ValueError("marketing leads: duplicate mql_id")
    if not deals["mql_id"].is_unique or not deals["seller_id"].is_unique:
        raise ValueError("closed deals: duplicate mql_id or seller_id")
    orphans = ~deals["mql_id"].isin(leads["mql_id"])
    if orphans.any():
        raise ValueError(f"closed deals: {int(orphans.sum())} rows reference unknown mql_id")

    leads["first_contact_date"] = pd.to_datetime(leads["first_contact_date"], utc=True)
    deals["won_date"] = pd.to_datetime(deals["won_date"], utc=True)
    for col in ("has_company", "has_gtin"):
        deals[col] = _bool(deals[col])

    def clean(df: pd.DataFrame) -> list[dict]:
        return [{k: (None if pd.isna(v) else v) for k, v in row.items()} for row in df.to_dict("records")]

    with engine.begin() as conn:
        conn.execute(text("DELETE FROM closed_deals"))
        conn.execute(text("DELETE FROM marketing_leads"))
        conn.execute(
            text(
                "INSERT INTO marketing_leads (mql_id, first_contact_date, landing_page_id, origin) "
                "VALUES (:mql_id, :first_contact_date, :landing_page_id, :origin)"
            ),
            clean(leads),
        )
        conn.execute(
            text(
                "INSERT INTO closed_deals (mql_id, seller_id, sdr_id, sr_id, won_date, business_segment, "
                "lead_type, lead_behaviour_profile, has_company, has_gtin, average_stock, business_type, "
                "declared_product_catalog_size, declared_monthly_revenue) VALUES (:mql_id, :seller_id, "
                ":sdr_id, :sr_id, :won_date, :business_segment, :lead_type, :lead_behaviour_profile, "
                ":has_company, :has_gtin, :average_stock, :business_type, :declared_product_catalog_size, "
                ":declared_monthly_revenue)"
            ),
            clean(deals),
        )
        counts = {
            "marketing_leads": conn.execute(text("SELECT COUNT(*) FROM marketing_leads")).scalar_one(),
            "closed_deals": conn.execute(text("SELECT COUNT(*) FROM closed_deals")).scalar_one(),
        }

    if counts["marketing_leads"] != len(leads) or counts["closed_deals"] != len(deals):
        raise RuntimeError(f"row-count mismatch after load: {counts} vs {len(leads)}/{len(deals)}")
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, default=BACKEND_DIR.parent / "datasets" / "raw")
    args = parser.parse_args()
    print(load(args.dir))
