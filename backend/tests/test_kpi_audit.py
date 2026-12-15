"""KPI audit tests: dashboard numbers must reconcile with independent SQL on the loaded data."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402
from app.services.kpi_audit import _compare  # noqa: E402


class CompareHelperTests(unittest.TestCase):
    def test_pass_within_tolerance(self) -> None:
        c = _compare("m", 10.004, 10.0, tolerance=0.01, tables=["t"], calculation="x")
        self.assertEqual(c.status, "pass")

    def test_fail_outside_tolerance(self) -> None:
        c = _compare("m", 10.5, 10.0, tolerance=0.01, tables=["t"], calculation="x")
        self.assertEqual(c.status, "fail")

    def test_missing_value_is_unavailable_not_zero(self) -> None:
        c = _compare("m", None, 10.0, tolerance=0.01, tables=["t"], calculation="x")
        self.assertEqual(c.status, "unavailable")
        c = _compare("m", 0, None, tolerance=0.01, tables=["t"], calculation="x")
        self.assertEqual(c.status, "unavailable")


class KpiAuditEndpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    def test_audit_reconciles_every_kpi(self) -> None:
        resp = self.client.get("/api/audit/kpis")
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["failed"], 0, body)
        self.assertTrue(body["materialized_view_fresh"], body["materialized_view_detail"])
        names = {c["metric"] for c in body["checks"]}
        self.assertIn("total_revenue", names)
        for c in body["checks"]:
            self.assertEqual(c["status"], "pass", c)


if __name__ == "__main__":
    unittest.main()
