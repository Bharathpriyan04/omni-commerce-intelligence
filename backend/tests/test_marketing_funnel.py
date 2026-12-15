"""Marketing funnel API: values must match an independent pandas computation of the source CSVs."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402

RAW = BACKEND_DIR.parent / "datasets" / "raw"
LEADS = RAW / "olist_marketing_qualified_leads_dataset.csv"
DEALS = RAW / "olist_closed_deals_dataset.csv"


@unittest.skipUnless(LEADS.exists() and DEALS.exists(), "funnel CSVs not present")
class MarketingFunnelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.body = TestClient(app).get("/api/marketing/funnel").json()
        cls.leads = pd.read_csv(LEADS)
        cls.deals = pd.read_csv(DEALS)

    def test_totals_match_source(self) -> None:
        self.assertEqual(self.body["total_leads"], len(self.leads))
        self.assertEqual(self.body["total_closed_deals"], len(self.deals))
        self.assertEqual(self.body["overall_conversion_pct"], round(100 * len(self.deals) / len(self.leads), 2))

    def test_origin_breakdown_sums_and_matches(self) -> None:
        rows = self.body["by_origin"]
        self.assertEqual(sum(r["leads"] for r in rows), len(self.leads))
        self.assertEqual(sum(r["closed_deals"] for r in rows), len(self.deals))
        merged = self.leads.merge(self.deals[["mql_id"]].assign(won=1), on="mql_id", how="left")
        merged["origin"] = merged["origin"].fillna("not_recorded")
        expected = merged.groupby("origin").agg(leads=("mql_id", "size"), won=("won", "sum"))
        for r in rows:
            self.assertEqual(r["leads"], int(expected.loc[r["origin"], "leads"]), r["origin"])
            self.assertEqual(r["closed_deals"], int(expected.loc[r["origin"], "won"]), r["origin"])

    def test_days_to_close_matches_pandas(self) -> None:
        m = self.deals.merge(self.leads, on="mql_id")
        days = (pd.to_datetime(m["won_date"], utc=True) - pd.to_datetime(m["first_contact_date"], utc=True)).dt.total_seconds() / 86400
        valid = days[days >= 0]
        self.assertEqual(self.body["deals_with_valid_close_time"], len(valid))
        self.assertAlmostEqual(self.body["days_to_close_median"], round(valid.median(), 1), places=1)

    def test_marketplace_coverage_is_reported_not_hidden(self) -> None:
        link = self.body["marketplace_link"]
        sellers = pd.read_csv(RAW / "olist_sellers_dataset.csv")
        self.assertEqual(link["sellers_found_in_marketplace"], int(self.deals.seller_id.isin(sellers.seller_id).sum()))
        self.assertTrue(any("closed-deal sellers appear" in n for n in self.body["notes"]))

    def test_zero_declared_revenue_not_averaged_in(self) -> None:
        for seg in self.body["by_segment"]:
            if seg["deals_with_declared_revenue"] == 0:
                self.assertIsNone(seg["median_declared_monthly_revenue"])


if __name__ == "__main__":
    unittest.main()
