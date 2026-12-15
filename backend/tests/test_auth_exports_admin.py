"""Auth, rate limiting, exports and admin data endpoints."""

from __future__ import annotations

import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from openpyxl import load_workbook

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.core.rate_limit import RateLimitMiddleware, SlidingWindow  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402

RAW = BACKEND_DIR.parent / "datasets" / "raw"
SECRET = "unit-test-secret-key-that-is-long-enough-123456"
PASSWORD = "correct horse battery staple"


def _configured(**extra):
    s = get_settings()
    values = {"app_secret_key": SECRET, "admin_username": "admin", "admin_password_hash": hash_password(PASSWORD),
              "admin_password": ""}
    values.update(extra)
    patches = [patch.object(s, k, v) for k, v in values.items()]
    return patches


class AuthTests(unittest.TestCase):
    def setUp(self) -> None:
        self.patches = _configured()
        for p in self.patches:
            p.start()
        self.client = TestClient(app)

    def tearDown(self) -> None:
        for p in self.patches:
            p.stop()

    def _token(self) -> str:
        r = self.client.post("/api/auth/login", json={"username": "admin", "password": PASSWORD})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["access_token"]

    def test_login_success_and_me(self) -> None:
        tok = self._token()
        r = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["username"], "admin")

    def test_wrong_password_rejected(self) -> None:
        r = self.client.post("/api/auth/login", json={"username": "admin", "password": "nope"})
        self.assertEqual(r.status_code, 401)
        self.assertNotIn("access_token", r.text)

    def test_protected_endpoints_need_token(self) -> None:
        self.assertEqual(self.client.post("/api/data/refresh").status_code, 401)
        self.assertEqual(self.client.post("/api/data/refresh", headers={"Authorization": "Bearer garbage"}).status_code, 401)

    def test_refresh_with_token(self) -> None:
        tok = self._token()
        r = self.client.post("/api/data/refresh", headers={"Authorization": f"Bearer {tok}"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["materialized_view_rows"], 99441)

    def test_expired_token_rejected(self) -> None:
        import jwt
        from datetime import datetime, timedelta, timezone
        old = jwt.encode({"sub": "admin", "role": "admin", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
                         SECRET, algorithm="HS256")
        self.assertEqual(self.client.post("/api/data/refresh", headers={"Authorization": f"Bearer {old}"}).status_code, 401)

    def test_token_signed_with_other_key_rejected(self) -> None:
        import jwt
        from datetime import datetime, timedelta, timezone
        forged = jwt.encode({"sub": "admin", "role": "admin", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
                            "a-different-secret-key-of-sufficient-length-000", algorithm="HS256")
        self.assertEqual(self.client.post("/api/data/refresh", headers={"Authorization": f"Bearer {forged}"}).status_code, 401)


class AuthNotConfiguredTests(unittest.TestCase):
    def test_locked_when_not_configured(self) -> None:
        s = get_settings()
        with patch.object(s, "app_secret_key", ""), patch.object(s, "admin_password_hash", ""), patch.object(s, "admin_password", ""):
            c = TestClient(app)
            self.assertEqual(c.post("/api/auth/login", json={"username": "admin", "password": "x"}).status_code, 503)
            self.assertEqual(c.post("/api/data/refresh").status_code, 503)
            self.assertFalse(c.get("/api/auth/status").json()["auth_configured"])

    def test_short_secret_counts_as_not_configured(self) -> None:
        s = get_settings()
        with patch.object(s, "app_secret_key", "short"), patch.object(s, "admin_password", "pw"):
            self.assertFalse(TestClient(app).get("/api/auth/status").json()["auth_configured"])


class RateLimitTests(unittest.TestCase):
    def test_sliding_window(self) -> None:
        w = SlidingWindow()
        self.assertEqual([w.allow("k", 3)[0] for _ in range(4)], [True, True, True, False])
        self.assertTrue(w.allow("other", 3)[0])

    def test_middleware_returns_429_with_retry_after(self) -> None:
        mini = FastAPI()
        mini.add_middleware(RateLimitMiddleware)

        @mini.get("/api/ping")
        def ping() -> dict:
            return {"ok": True}

        with patch.object(get_settings(), "rate_limit_per_minute", 2):
            c = TestClient(mini)
            responses = [c.get("/api/ping") for _ in range(3)]
        self.assertEqual([r.status_code for r in responses], [200, 200, 429])
        self.assertIn("retry-after", {k.lower() for k in responses[2].headers})


class ExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    def test_kpi_csv_matches_dashboard(self) -> None:
        dash = self.client.get("/api/dashboard/summary").json()
        r = self.client.get("/api/export/kpis.csv")
        self.assertEqual(r.status_code, 200)
        self.assertIn("text/csv", r.headers["content-type"])
        self.assertIn("attachment", r.headers["content-disposition"])
        text = r.content.decode("utf-8-sig")
        self.assertIn(f"Total revenue (BRL),{dash['total_revenue']}", text)

    def test_xlsx_opens_and_has_values(self) -> None:
        r = self.client.get("/api/export/monthly-sales.xlsx")
        self.assertEqual(r.status_code, 200)
        ws = load_workbook(io.BytesIO(r.content)).active
        sales = self.client.get("/api/sales/overview").json()
        self.assertEqual(ws.max_row - 1, len(sales["monthly_sales"]))

    def test_pdf_is_pdf(self) -> None:
        r = self.client.get("/api/export/kpi-audit.pdf")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b"%PDF"))

    def test_unknown_dataset_and_format(self) -> None:
        self.assertEqual(self.client.get("/api/export/nope.csv").status_code, 400)
        self.assertEqual(self.client.get("/api/export/kpis.exe").status_code, 422)

    def test_export_respects_filters(self) -> None:
        all_rows = self.client.get("/api/export/state-revenue.csv").content.decode("utf-8-sig").splitlines()
        sp = self.client.get("/api/export/state-revenue.csv?state=SP").content.decode("utf-8-sig").splitlines()
        self.assertLess(len(sp), len(all_rows))

    def test_csv_blank_not_zero_for_missing(self) -> None:
        from app.api.routes.exports import _to_csv
        out = _to_csv(["a", "b"], [["x", None]]).decode("utf-8-sig")
        self.assertIn("x,\r\n", out)


@unittest.skipUnless((RAW / "olist_closed_deals_dataset.csv").exists(), "funnel CSVs not present")
class UploadTests(unittest.TestCase):
    def setUp(self) -> None:
        self.patches = _configured()
        for p in self.patches:
            p.start()
        self.client = TestClient(app)
        tok = self.client.post("/api/auth/login", json={"username": "admin", "password": PASSWORD}).json()["access_token"]
        self.h = {"Authorization": f"Bearer {tok}"}

    def tearDown(self) -> None:
        for p in self.patches:
            p.stop()

    def _files(self, leads: bytes, deals: bytes, name: str = "a.csv"):
        return {"leads": (name, leads, "text/csv"), "deals": ("b.csv", deals, "text/csv")}

    def test_upload_requires_token(self) -> None:
        r = self.client.post("/api/data/upload/marketing-funnel", files=self._files(b"x", b"y"))
        self.assertEqual(r.status_code, 401)

    def test_upload_valid_files_reloads_and_records_history(self) -> None:
        leads = (RAW / "olist_marketing_qualified_leads_dataset.csv").read_bytes()
        deals = (RAW / "olist_closed_deals_dataset.csv").read_bytes()
        r = self.client.post("/api/data/upload/marketing-funnel", files=self._files(leads, deals), headers=self.h)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual((r.json()["marketing_leads"], r.json()["closed_deals"]), (8000, 842))
        st = self.client.get("/api/data/status").json()
        self.assertEqual(st["table_counts"]["marketing_leads"], 8000)
        self.assertTrue(any(i["dataset_source"].startswith("marketing_funnel:upload:") for i in st["imports"]))

    def test_bad_file_rejected_and_existing_data_untouched(self) -> None:
        before = self.client.get("/api/data/status").json()["table_counts"]["marketing_leads"]
        bad = b"mql_id,first_contact_date\n1,2020-01-01\n"
        deals = (RAW / "olist_closed_deals_dataset.csv").read_bytes()
        r = self.client.post("/api/data/upload/marketing-funnel", files=self._files(bad, deals), headers=self.h)
        self.assertEqual(r.status_code, 400)
        self.assertIn("missing required columns", r.json()["message"])
        self.assertEqual(self.client.get("/api/data/status").json()["table_counts"]["marketing_leads"], before)

    def test_orphan_deals_rejected(self) -> None:
        leads = b"mql_id,first_contact_date,landing_page_id,origin\nA,2020-01-01,L,social\n"
        deals = (RAW / "olist_closed_deals_dataset.csv").read_bytes()
        r = self.client.post("/api/data/upload/marketing-funnel", files=self._files(leads, deals), headers=self.h)
        self.assertEqual(r.status_code, 400)

    def test_non_csv_rejected(self) -> None:
        leads = (RAW / "olist_marketing_qualified_leads_dataset.csv").read_bytes()
        deals = (RAW / "olist_closed_deals_dataset.csv").read_bytes()
        r = self.client.post("/api/data/upload/marketing-funnel", files=self._files(leads, deals, name="a.exe"), headers=self.h)
        self.assertEqual(r.status_code, 400)


if __name__ == "__main__":
    unittest.main()
