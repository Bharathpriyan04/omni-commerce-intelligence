# API Documentation — FastAPI Backend

Interactive Swagger UI: `/docs` | ReDoc: `/redoc` | Detailed Reference: [backend_api_documentation.md](file:///d:/DV%20Project/docs/backend_api_documentation.md)

## Endpoint Inventory

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Service, PostgreSQL connectivity (`SELECT 1`), and loaded model count (`3`) |
| `GET` | `/api/dashboard/summary` | Executive KPIs (`total_revenue`, `total_orders`, `total_customers`, AOV, delivery, reviews) + filter lists |
| `GET` | `/api/sales/overview` | Monthly & daily sales trends, category & state revenue, payment methods, order statuses |
| `GET` | `/api/customers/overview` | Repeat vs one-time stats, spend distribution, state breakdown, searchable paginated customer table |
| `GET` | `/api/products/overview` | Category performance + sortable, searchable, paginated product table |
| `GET` | `/api/delivery/overview` | Actual vs estimated lead time, late delivery %, state metrics, delay buckets |
| `GET` | `/api/reviews/overview` | Review score distribution (1–5), category averages, delivery timeliness vs review score |
| `GET` | `/api/segmentation/summary` | RFM + K-Means segment counts, shares, and revenue contribution |
| `GET` | `/api/ml/forecast` | Daily sales forecast (`horizon` 1–90 days) with 95% prediction intervals |
| `GET` | `/api/ml/segments` | ML segmentation cluster breakdown and evaluation metrics |
| `POST` | `/api/ml/inactivity/predict` | Experimental inactivity risk scoring for validated `InactivityPredictRequest` payload |
| `GET` | `/api/ml/models` | Active models and metrics from `model_metrics` (internal paths & credentials stripped) |

## Error Handling & Security
- `400` (`invalid_parameters`): Invalid date ordering (`start_date > end_date`) or malformed state code.
- `422` (`validation_error`): Out-of-bounds pagination, forecast horizon, or POST schema errors.
- `503` (`database_unavailable` / `model_unavailable`): Sanitized error payloads with zero credential or filesystem leakage.
