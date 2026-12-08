# Testing & Validation Summary

Detailed per-phase logs: [api_testing_report.md](file:///d:/DV%20Project/reports/api_testing_report.md), [frontend_testing_report.md](file:///d:/DV%20Project/reports/frontend_testing_report.md), [end_to_end_testing_report.md](file:///d:/DV%20Project/reports/end_to_end_testing_report.md), [DOCKER_VERIFICATION_REPORT.md](file:///d:/DV%20Project/docs/DOCKER_VERIFICATION_REPORT.md).

## 1. Automated Test Coverage

| Suite | Scope Covered | Latest Executed Result |
|---|---|---|
| `backend/tests/test_dataset_validator.py` | 9 raw CSV existence/schema checks, safe nested ZIP extraction | `2/2 PASSED` |
| `backend/tests/test_data_processing.py` | Geolocation outlier/dedup, unmapped categories, null preservation, composite review keys | `4/4 PASSED` |
| `backend/tests/test_database_schema.py` | 12 tables, PKs/FKs/indexes, Alembic head, FK `IntegrityError` rollback | `4/4 PASSED` |
| `backend/tests/test_db_loader.py` | Row count reconciliation, `0` orphans, idempotent re-import, mid-tx rollback | `4/4 PASSED` |
| `backend/tests/test_phase5_ml_eda.py` | EDA reconciliation, RFM bounds, chronological splits, leakage-free inactivity, Joblib load | `5/5 PASSED` |
| `backend/tests/test_api_endpoints.py` | All `/api/*` endpoints, Swagger `/docs`, `400`/`422` validation, `503` sanitized DB/model errors | `10/10 PASSED` |
| `frontend/src/tests/App.test.tsx` | 11 nav links, KPI rendering, filters, error retry, ML form validation, model table | `5/5 PASSED` |
| `tests/e2e_playwright.py` | Live Vite + FastAPI + Postgres Chrome Workflows A–F, all 11 routes, 4 viewports (`0` console/page errors) | **PASSED** |

## 2. Docker Testing Separation
- Because Docker Desktop / Docker Engine is not installed on the current Windows host, Docker Compose container build/startup tests remain **pending execution on a Docker-enabled host**.
