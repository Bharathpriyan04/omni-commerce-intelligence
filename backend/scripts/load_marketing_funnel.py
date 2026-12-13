"""Load the Olist Marketing Funnel CSVs into the database (idempotent, validated, transactional).

Usage (DATABASE_URL or POSTGRES_* env vars select the target database):
    python scripts/load_marketing_funnel.py --dir ../datasets/raw

Expects olist_marketing_qualified_leads_dataset.csv and olist_closed_deals_dataset.csv in --dir.
Missing values are stored as NULL, never as 0 or a placeholder.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import engine  # noqa: E402
from app.services.funnel_loader import load_funnel_bytes  # noqa: E402

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, default=BACKEND_DIR.parent / "datasets" / "raw")
    args = parser.parse_args()
    leads = (args.dir / "olist_marketing_qualified_leads_dataset.csv").read_bytes()
    deals = (args.dir / "olist_closed_deals_dataset.csv").read_bytes()
    print(load_funnel_bytes(engine, leads, deals, source=f"cli:{args.dir.name}"))
