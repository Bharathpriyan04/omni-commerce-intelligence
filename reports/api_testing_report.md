# Phase 6 API Testing & Live Verification Report

- **Generated (UTC):** 2026-12-07T17:04:00+00:00
- **Backend Application:** `app.main:app` (FastAPI `0.139.2`, Python `3.14.0`, PostgreSQL 19)

---

## 1. Automated `pytest` Results (Phases 2–6 Combined)

Executed `pytest -v` in `d:\DV Project\backend`: **29 passed in 90.37s** (`0` failures).

* `tests/test_api_endpoints.py`: **10/10 PASSED**
  * `test_health_and_swagger_docs` — Verified `/api/health`, `/docs`, and all 12 `/api/*` paths in `/openapi.json`.
  * `test_dashboard_summary_and_filters` — Verified unfiltered totals (`total_revenue=15422461.77`, `total_orders=96478`, `total_customers=93358`, `average_order_value=159.86`) and narrowed `state=sp` + date-range filters.
  * `test_sales_overview` — Verified monthly, daily, category, 27 states, payment methods, and 8 order statuses.
  * `test_customers_overview_pagination_and_search` — Verified `93,358` customers (`2,801` repeat / `90,557` one-time) and pagination.
  * `test_products_overview_pagination_and_sorting` — Verified pagination and `sort_by=units`.
  * `test_delivery_and_reviews_overview` — Verified `96,470` evaluated deliveries (`8.11%` late) and `99,224` reviews across 5 delay buckets.
  * `test_segmentation_and_ml_endpoints` — Verified `/api/segmentation/summary`, `/api/ml/segments`, `/api/ml/forecast?horizon=14`, `POST /api/ml/inactivity/predict`, and `/api/ml/models` (confirmed no `artifact_path`, `.joblib`, or DB password exposure).
  * `test_invalid_inputs_return_400_or_422` — Verified `400` (`start_date > end_date`, `state=SAO`) and `422` (`horizon=365`, invalid POST body).
  * `test_database_error_handling_returns_503_sanitized` — Verified simulated `OperationalError` returns `503` (`database_unavailable`) with no leaked secrets.
  * `test_missing_model_handling_returns_503_sanitized` — Verified missing model directory returns `503` (`model_unavailable`) with no leaked paths.
* Existing Phases 2–5 tests: **19/19 PASSED** (`test_data_processing.py`, `test_database_schema.py`, `test_dataset_validator.py`, `test_db_loader.py`, `test_phase5_ml_eda.py`).

---

## 2. Live Uvicorn Server Probe Results (`127.0.0.1:8012`)

Started `uvicorn app.main:app --host 127.0.0.1 --port 8012` and probed all 14 live HTTP endpoints via `httpx.Client`:

| Method | Endpoint | HTTP Status | Latency (ms) | Verified Output Summary |
|---|---|---:|---:|---|
| `GET` | `/api/health` | `200` | `9.3` | `healthy`, DB connected, 3 models |
| `GET` | `/docs` | `200` | `2.7` | Swagger UI served |
| `GET` | `/openapi.json` | `200` | `289.8` | Full OpenAPI schema generated |
| `GET` | `/api/dashboard/summary` | `200` | `5,544.1` | `total_revenue=15422461.77`, `total_orders=96478`, `total_customers=93358` |
| `GET` | `/api/sales/overview` | `200` | `17,191.8` | Monthly, daily, category, state, payment, status series |
| `GET` | `/api/customers/overview?page=1&page_size=3` | `200` | `6,956.6` | Paginated customer metrics & table |
| `GET` | `/api/products/overview?page=1&page_size=3` | `200` | `8,422.0` | Paginated products & category performance |
| `GET` | `/api/delivery/overview` | `200` | `4,074.4` | State delivery metrics & delay buckets |
| `GET` | `/api/reviews/overview` | `200` | `3,394.0` | Score distribution & delay impact |
| `GET` | `/api/segmentation/summary` | `200` | `2,407.1` | Cold load of 93,358 RFM predictions (cached thereafter) |
| `GET` | `/api/ml/forecast?horizon=7` | `200` | `601.7` | `Random Forest Regressor`, 7 days (`2018-08-20`: `R$ 43,200.21`) |
| `GET` | `/api/ml/segments` | `200` | `3.2` | Cached segment breakdown |
| `POST` | `/api/ml/inactivity/predict` | `200` | `18.1` | `inactivity_risk_score=0.2417`, `predicted_inactive=0`, `Low Risk (Higher Return Propensity)` |
| `GET` | `/api/ml/models` | `200` | `11.0` | `total_models=3` from PostgreSQL `model_metrics` |

---

## 3. Observed Performance Notes & Warnings

* Cold `/api/sales/overview` took `17.19s` because it executes 7 multi-table aggregations across ~100k orders and ~112k items on demand. Adding PostgreSQL indexes/materialized views or short-TTL response caching can be considered during Phase 8 integration if sub-second UI switching is desired.
* Initial live probe attempt (`stdout=subprocess.PIPE` without draining pipe) timed out on the 13th request due to stdout pipe buffering; rerunning with unbuffered output confirmed all 14 endpoints respond cleanly with `200 OK`.
* Non-blocking deprecation warnings appeared in `pytest` (`anyio` `CallSpec2`, `starlette.testclient` `httpx2`, `alembic.config` `path_separator`, and `joblib` NumPy 2.5 array shape setter).
