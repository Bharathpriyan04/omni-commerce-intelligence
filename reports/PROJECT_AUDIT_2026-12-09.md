# Project Audit: Omni-Commerce Intelligence

Date: 2026-12-09. Repository: Bharathpriyan04/omni-commerce-intelligence, branch `main`, HEAD `f62a856` (4 commits, all 2026-12-08). Everything below was checked in this session unless marked "from docs".

## 1. What exists (verified)

| Area | Finding |
|---|---|
| Backend | FastAPI app with 9 route modules (health, dashboard, sales, products, customers, segmentation, delivery, reviews, ml), centralized exception handlers, structured logging, CORS, SQLAlchemy engine with pooling. About 4,000 lines of services. |
| Database | Alembic migrations `0001_initial_schema` and `0002_analytics_mview_and_indexes`. `Settings` normalizes `postgres://` to `postgresql+psycopg2://`. |
| ML | All three `.joblib` artifacts load (`customer_segmentation`, `sales_forecasting`, `customer_inactivity`). Each is a dict with version, training date, feature columns and test metrics. They were pickled with scikit-learn 1.9.0 and load with an `InconsistentVersionWarning` under 1.9.1. |
| Frontend | React 18 + Vite + Tailwind + Recharts, 11 pages. `npm run build` succeeds. `npm test` passes 5 of 5 (Recharts logs zero-size container warnings under jsdom). |
| Deployment config | `render.yaml` (API plus static site), Dockerfiles, `docker-compose.yml`, nginx config. |
| Docs and reports | Extensive `docs/` and `reports/`, left intact. |

## 2. Blockers found

1. **Raw dataset is not in the repository.** `datasets/` does not exist (CSVs are gitignored). Nothing can be ingested, reconciled or trained without the nine Olist CSVs.
2. **No database is reachable from this workspace.** The backend API test suite fails at the first endpoint test with HTTP 503 (`database_unavailable`). No PostgreSQL server is installed here and the Docker daemon is not running. The Neon connection string lives only in the user's Render/Neon accounts.
3. **No credentials in the workspace** for Kaggle (official dataset source), Neon, Render or Vercel.

## 3. Gaps against the master prompt

- No Three.js / React Three Fiber / Framer Motion / TanStack Query / Zod / React Hook Form in `frontend/package.json`. No 3D visualizations exist.
- No authentication, no rate limiting (`pyjwt` and `passlib` are listed in requirements but unused). CORS allows all methods and headers with credentials.
- No data upload, import-history or dataset-refresh endpoints; ingestion is CLI-only.
- No export endpoints (CSV, Excel, PDF).
- No dashboard health / KPI reconciliation report. No `GET /api/models` metadata beyond the registry, no retraining controls.
- No GitHub Actions CI. `render.yaml` hosts the frontend on Render rather than Vercel. Production start command runs `alembic upgrade head` on every boot.
- Documented performance risk: cold `sales_overview` and `products_overview` take about 7 s (from `reports/known_limitations.md`, not re-measured).
- `scikit-learn>=1.9.0` is unpinned, so artifacts and runtime can drift; pin to the training version.
- Docs state Docker was never run live (from `FINAL_HANDOVER.md`).

## 4. Not verified yet (needs data and a database)

Revenue figures quoted in the README (`R$ 15,422,461.77` completed payment revenue, `99,441` orders), KPI reconciliation, model metrics, endpoint latency, and the Playwright e2e suite. None of these are confirmed in this session.

## 5. Implementation plan

1. Obtain the real dataset through Kaggle (official, CC BY-NC-SA 4.0) or from the user's local `datasets/raw/`, record provenance and SHA-256 hashes.
2. Stand up PostgreSQL (the user's Neon project) and run migrations plus idempotent load; verify row counts and orphans.
3. Add a KPI audit module and `GET /api/v1/audit/kpis` that reconciles each KPI against an independent SQL query, with "Unavailable" semantics instead of zeros.
4. Re-run and fix the backend test suite against a real database; pin dependency versions; validate or retrain models.
5. Add auth with an explicit demo mode, rate limiting, restricted CORS, upload/import-history/export endpoints.
6. Add 3D components (React Three Fiber) driven by API data with 2D fallbacks, lazy loading and reduced-motion support.
7. Add GitHub Actions CI, move the frontend to Vercel, keep the API on Render, run Playwright against the live URLs.
8. Update documentation and write the handover report with only what was actually run.
