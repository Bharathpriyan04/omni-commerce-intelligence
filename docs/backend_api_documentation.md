# Omni-Commerce Intelligence — Backend API Documentation

- **Framework:** FastAPI (`app/main.py`)
- **Interactive Swagger UI:** `/docs`
- **ReDoc:** `/redoc`
- **OpenAPI Schema:** `/openapi.json`
- **Base Prefix:** `/api`

---

## 1. Architecture Overview

- `app/main.py`: FastAPI initialization, CORS middleware (configured from `CORS_ORIGINS`), structured JSON request logging, and sanitized global exception handlers (`400`, `422`, `503`, `500`).
- `app/core/`: Structured JSON logger (`logging_config.py`) and domain exceptions (`exceptions.py`).
- `app/database/`: PostgreSQL SQLAlchemy engine, `SessionLocal`, `get_db`, and connection health check (`session.py`).
- `app/schemas/`: Pydantic v2 request/response validation schemas (`common.py`, `analytics.py`, `ml.py`).
- `app/services/analytics_service.py`: Parameterized PostgreSQL SQL queries with order-level payment aggregation (avoiding fan-out double counting) and global filters.
- `app/services/ml_inference_service.py`: Cached Joblib model loader (`MLModelManager`) serving predictions without retraining on requests and without exposing filesystem paths or DB credentials.
- `app/api/routes/`: Modular FastAPI routers (`health`, `dashboard`, `sales`, `customers`, `products`, `delivery`, `reviews`, `segmentation`, `ml`).

---

## 2. Global Query Filters (Analytics Endpoints)

Supported on `/api/dashboard/summary`, `/api/sales/overview`, `/api/customers/overview`, `/api/products/overview`, `/api/delivery/overview`, and `/api/reviews/overview`:

| Parameter | Type | Validation | Behavior |
|---|---|---|---|
| `start_date` | `YYYY-MM-DD` | Must be `<= end_date` | Inclusive purchase start date (UTC) |
| `end_date` | `YYYY-MM-DD` | Must be `>= start_date` | Inclusive purchase end date (UTC) |
| `category` | `string` | `1..120` chars, lowercased | English product category name (e.g. `health_beauty`) |
| `state` | `string` | Regex `^[A-Za-z]{2}$`, uppercased | Brazilian customer state code (e.g. `SP`, `RJ`) |
| `order_status` | `enum` | One of the 8 Olist statuses | When omitted on revenue endpoints, defaults to `delivered` |

---

## 3. Endpoint Reference

### System & Health
* **`GET /api/health`**
  * Checks PostgreSQL connectivity (`SELECT 1`) and verifies presence of all 3 trained Joblib models.
  * Returns `200 OK` (`healthy`) or `503 Service Unavailable` (`degraded`) when the DB is unreachable.

### Analytics & Dashboard
* **`GET /api/dashboard/summary`**
  * Returns executive KPIs: `total_revenue`, `total_orders`, `total_all_status_orders`, `total_customers`, `average_order_value`, `average_review_score`, `delivery_performance`, plus `available_categories` and `available_states`.
* **`GET /api/sales/overview`**
  * Returns `monthly_sales`, `daily_sales`, `category_revenue`, `state_revenue`, `payment_methods`, and `order_status_distribution`.
* **`GET /api/customers/overview`**
  * Query params: global filters + `page` (`>=1`), `page_size` (`1..100`), `search` (customer ID or city).
  * Returns `total_customers`, `repeat_customers`, `one_time_customers`, `repeat_customer_pct`, `avg_purchase_frequency`, `avg_customer_spend`, `median_customer_spend`, `purchase_frequency_distribution`, `state_distribution`, `pagination`, and `customers`.
* **`GET /api/products/overview`**
  * Query params: global filters + `page` (`>=1`), `page_size` (`1..100`), `sort_by` (`revenue` | `units` | `price` | `review`), `search`.
  * Returns `category_performance`, `pagination`, and `products`.
* **`GET /api/delivery/overview`**
  * Returns `summary` (avg/median actual days, avg estimated days, late orders & %), `estimated_vs_actual_avg_diff_days`, `state_performance`, `delay_distribution`, and `order_status_distribution`.
* **`GET /api/reviews/overview`**
  * Returns `total_reviews`, `average_review_score`, `review_distribution`, `delay_vs_review`, and `category_reviews`.
* **`GET /api/segmentation/summary`**
  * Loads `customer_segmentation.joblib` and returns segment counts, shares, mean RFM metrics, and revenue contributions across the 4 clusters.

### Machine Learning Inference & Registry
* **`GET /api/ml/forecast?horizon=30`**
  * Validates `1 <= horizon <= 90`. Projects daily completed revenue with 95% prediction intervals (`is_forecast: true` + explicit forecast disclaimer).
* **`GET /api/ml/segments`**
  * Returns customer segmentation clusters, counts, and Silhouette/Davies-Bouldin evaluation metrics.
* **`POST /api/ml/inactivity/predict`**
  * Accepts validated customer history features (`InactivityPredictRequest`) and returns `inactivity_risk_score`, `predicted_inactive`, `risk_tier`, model metadata, and an explicit disclaimer stating it predicts a **historical inactivity proxy, not verified churn**.
* **`GET /api/ml/models?include_inactive=false`**
  * Queries PostgreSQL `model_metrics` and returns model metadata and evaluation metrics without exposing internal filesystem paths (`artifact_path` is stripped).

---

## 4. Standardized Error Responses

| HTTP Status | `error` Code | Cause |
|---|---|---|
| `400` | `invalid_parameters` | Invalid filter combination (e.g., `start_date > end_date` or malformed `state`) |
| `422` | `validation_error` | Out-of-bounds pagination/horizon or invalid JSON request body |
| `503` | `database_unavailable` | PostgreSQL connection or query failure (sanitized; no credentials exposed) |
| `503` | `model_unavailable` | Missing or unreadable Joblib artifact (sanitized; no server paths exposed) |
| `500` | `internal_server_error` | Unexpected server error |

---

## 5. Running the Backend Server Locally

```bash
cd "d:\DV Project\backend"
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Then open `http://127.0.0.1:8000/docs` in a browser.
