"""Phase 6 automated API tests using FastAPI TestClient."""

from __future__ import annotations

import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

import pandas as pd

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.database import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.ml_inference_service import MLModelManager, get_ml_manager  # noqa: E402


class FastAPIEndpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_health_and_swagger_docs(self) -> None:
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "healthy")
        self.assertEqual(body["database"], "connected")
        self.assertEqual(body["models_loaded"], 3)

        docs_resp = self.client.get("/docs")
        self.assertEqual(docs_resp.status_code, 200)

        openapi_resp = self.client.get("/openapi.json")
        self.assertEqual(openapi_resp.status_code, 200)
        paths = openapi_resp.json()["paths"]
        for expected in [
            "/api/health",
            "/api/dashboard/summary",
            "/api/sales/overview",
            "/api/customers/overview",
            "/api/products/overview",
            "/api/delivery/overview",
            "/api/reviews/overview",
            "/api/segmentation/summary",
            "/api/ml/forecast",
            "/api/ml/segments",
            "/api/ml/inactivity/predict",
            "/api/ml/models",
        ]:
            self.assertIn(expected, paths)

    def test_dashboard_summary_and_filters(self) -> None:
        resp = self.client.get("/api/dashboard/summary")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["total_orders"], 96478)
        self.assertEqual(data["total_all_status_orders"], 99441)
        self.assertEqual(data["total_customers"], 93358)
        self.assertAlmostEqual(data["total_revenue"], 15422461.77, places=2)
        self.assertAlmostEqual(data["average_order_value"], 159.86, places=2)
        self.assertIn("SP", data["available_states"])
        self.assertIn("health_beauty", data["available_categories"])

        # Filtered by state=SP and date range
        filtered = self.client.get(
            "/api/dashboard/summary",
            params={"state": "sp", "start_date": "2018-01-01", "end_date": "2018-06-30"},
        )
        self.assertEqual(filtered.status_code, 200)
        fdata = filtered.json()
        self.assertEqual(fdata["filters"]["state"], "SP")
        self.assertGreater(fdata["total_orders"], 0)
        self.assertLess(fdata["total_orders"], data["total_orders"])

    def test_sales_overview(self) -> None:
        resp = self.client.get("/api/sales/overview")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertGreater(len(data["monthly_sales"]), 15)
        self.assertGreater(len(data["daily_sales"]), 500)
        self.assertGreater(len(data["category_revenue"]), 10)
        self.assertEqual(len(data["state_revenue"]), 27)
        self.assertGreaterEqual(len(data["payment_methods"]), 4)
        self.assertEqual(len(data["order_status_distribution"]), 8)

    def test_customers_overview_pagination_and_search(self) -> None:
        resp = self.client.get("/api/customers/overview", params={"page": 1, "page_size": 5})
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["total_customers"], 93358)
        self.assertEqual(data["repeat_customers"], 2801)
        self.assertEqual(data["one_time_customers"], 90557)
        self.assertEqual(len(data["customers"]), 5)
        self.assertEqual(data["pagination"]["page_size"], 5)

    def test_products_overview_pagination_and_sorting(self) -> None:
        resp = self.client.get("/api/products/overview", params={"page": 1, "page_size": 5, "sort_by": "units"})
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(len(data["products"]), 5)
        self.assertGreaterEqual(data["products"][0]["units_sold"], data["products"][1]["units_sold"])
        self.assertGreater(len(data["category_performance"]), 50)

    def test_delivery_and_reviews_overview(self) -> None:
        deliv = self.client.get("/api/delivery/overview")
        self.assertEqual(deliv.status_code, 200)
        d_data = deliv.json()
        self.assertEqual(d_data["summary"]["evaluated_orders"], 96470)
        self.assertAlmostEqual(d_data["summary"]["late_delivery_pct"], 8.11, places=1)
        self.assertEqual(len(d_data["delay_distribution"]), 5)

        rev = self.client.get("/api/reviews/overview")
        self.assertEqual(rev.status_code, 200)
        r_data = rev.json()
        self.assertEqual(r_data["total_reviews"], 99224)
        self.assertEqual(len(r_data["review_distribution"]), 5)
        self.assertEqual(len(r_data["delay_vs_review"]), 5)

    def test_segmentation_and_ml_endpoints(self) -> None:
        seg_sum = self.client.get("/api/segmentation/summary")
        self.assertEqual(seg_sum.status_code, 200)
        s_data = seg_sum.json()
        self.assertEqual(s_data["customers_clustered"], 93358)
        self.assertEqual(s_data["optimal_k"], 4)
        self.assertEqual(sum(seg["customer_count"] for seg in s_data["segments"]), 93358)

        ml_seg = self.client.get("/api/ml/segments")
        self.assertEqual(ml_seg.status_code, 200)
        self.assertEqual(ml_seg.json()["customers_clustered"], 93358)

        fcst = self.client.get("/api/ml/forecast", params={"horizon": 14})
        self.assertEqual(fcst.status_code, 200)
        f_data = fcst.json()
        self.assertEqual(f_data["horizon_days"], 14)
        self.assertTrue(f_data["is_forecast"])
        self.assertEqual(len(f_data["predictions"]), 14)
        for pt in f_data["predictions"]:
            self.assertGreaterEqual(pt["upper_bound_95"], pt["predicted_revenue"])
            self.assertGreaterEqual(pt["predicted_revenue"], pt["lower_bound_95"])

        inact_payload = {
            "customer_unique_id": "test_cust_123",
            "recency_at_cutoff_days": 30.0,
            "tenure_days": 150.0,
            "past_order_count": 2,
            "past_total_spend": 450.0,
            "past_avg_order_value": 225.0,
            "past_total_items": 3,
            "past_distinct_categories": 2,
            "past_avg_review_score": 5.0,
            "has_review_history": 1,
            "past_late_delivery_rate": 0.0,
            "past_avg_delivery_days": 8.0,
            "past_credit_card_share": 1.0,
            "past_max_installments": 4,
            "customer_state": "sp",
        }
        inact = self.client.post("/api/ml/inactivity/predict", json=inact_payload)
        self.assertEqual(inact.status_code, 200)
        i_data = inact.json()
        self.assertEqual(i_data["customer_unique_id"], "test_cust_123")
        self.assertTrue(0.0 <= i_data["inactivity_risk_score"] <= 1.0)
        self.assertIn("not verified customer churn", i_data["experimental_disclaimer"].lower())

        models_resp = self.client.get("/api/ml/models")
        self.assertEqual(models_resp.status_code, 200)
        m_data = models_resp.json()
        self.assertEqual(m_data["total_models"], 3)
        raw_text = models_resp.text
        self.assertNotIn("artifact_path", raw_text)
        self.assertNotIn(".joblib", raw_text)
        self.assertNotIn(get_settings().postgres_password or "DO_NOT_MATCH", raw_text)

    def test_invalid_inputs_return_400_or_422(self) -> None:
        # start_date > end_date
        bad_dates = self.client.get(
            "/api/dashboard/summary",
            params={"start_date": "2018-06-01", "end_date": "2018-01-01"},
        )
        self.assertEqual(bad_dates.status_code, 400)

        # invalid state format
        bad_state = self.client.get("/api/sales/overview", params={"state": "SAO"})
        self.assertEqual(bad_state.status_code, 400)

        # invalid horizon
        bad_horizon = self.client.get("/api/ml/forecast", params={"horizon": 365})
        self.assertEqual(bad_horizon.status_code, 422)

        # invalid inactivity payload
        bad_payload = self.client.post("/api/ml/inactivity/predict", json={"customer_state": "INVALID"})
        self.assertEqual(bad_payload.status_code, 422)

    def test_database_error_handling_returns_503_sanitized(self) -> None:
        class BrokenSession:
            def execute(self, *args, **kwargs):
                raise OperationalError("SELECT 1", {}, Exception("simulated db failure with secret_pwd"))

        def broken_db():
            yield BrokenSession()

        app.dependency_overrides[get_db] = broken_db
        resp = self.client.get("/api/dashboard/summary")
        self.assertEqual(resp.status_code, 503)
        body = resp.json()
        self.assertEqual(body["error"], "database_unavailable")
        self.assertNotIn("secret_pwd", resp.text)

    def test_missing_model_handling_returns_503_sanitized(self) -> None:
        with tempfile.TemporaryDirectory() as empty_dir:
            empty_manager = MLModelManager(models_dir=Path(empty_dir))
            app.dependency_overrides[get_ml_manager] = lambda: empty_manager

            fcst = self.client.get("/api/ml/forecast")
            self.assertEqual(fcst.status_code, 503)
            self.assertEqual(fcst.json()["error"], "model_unavailable")
            self.assertNotIn(empty_dir, fcst.text)

            seg = self.client.get("/api/ml/segments")
            self.assertEqual(seg.status_code, 503)
            self.assertEqual(seg.json()["error"], "model_unavailable")

            inact = self.client.post(
                "/api/ml/inactivity/predict",
                json={
                    "recency_at_cutoff_days": 30.0,
                    "tenure_days": 150.0,
                    "past_order_count": 2,
                    "past_total_spend": 450.0,
                    "past_avg_order_value": 225.0,
                    "past_total_items": 3,
                    "past_distinct_categories": 2,
                    "past_avg_review_score": 5.0,
                    "has_review_history": 1,
                    "past_late_delivery_rate": 0.0,
                    "past_avg_delivery_days": 8.0,
                    "past_credit_card_share": 1.0,
                    "past_max_installments": 4,
                    "customer_state": "SP",
                },
            )
            self.assertEqual(inact.status_code, 503)
            self.assertEqual(inact.json()["error"], "model_unavailable")

    def test_empty_db_segmentation_returns_200_and_cors_on_errors(self) -> None:
        empty_rfm = pd.DataFrame(
            columns=["customer_unique_id", "last_purchase_ts", "frequency", "monetary", "recency_days"]
        )
        fresh_manager = MLModelManager()
        app.dependency_overrides[get_ml_manager] = lambda: fresh_manager

        with patch("app.services.ml_inference_service.compute_rfm_dataframe", return_value=(empty_rfm, datetime.now(timezone.utc))):
            seg_sum = self.client.get("/api/segmentation/summary")
            self.assertEqual(seg_sum.status_code, 200)
            self.assertEqual(seg_sum.json()["customers_clustered"], 0)
            self.assertEqual(seg_sum.json()["segments"], [])

            ml_seg = self.client.get("/api/ml/segments")
            self.assertEqual(ml_seg.status_code, 200)
            self.assertEqual(ml_seg.json()["customers_clustered"], 0)

        err_resp = self.client.get(
            "/api/dashboard/summary",
            params={"start_date": "2018-06-01", "end_date": "2018-01-01"},
            headers={"Origin": "http://localhost:5173"},
        )
        self.assertEqual(err_resp.status_code, 400)
        self.assertEqual(err_resp.headers.get("access-control-allow-origin"), "http://localhost:5173")


if __name__ == "__main__":
    unittest.main()
