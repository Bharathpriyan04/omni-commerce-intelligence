# OMNI-COMMERCE INTELLIGENCE: Final Project Report

**An AI-Powered E-Commerce Business Analytics, Customer Behaviour and Sales Intelligence Platform**

---

## 1. Abstract
E-commerce marketplaces generate high-volume relational transaction streams across orders, payments, items, logistics, and reviews, yet raw CSV datasets frequently suffer from join fan-out inflation, inconsistent missing values, and unmapped dimensions. **OMNI-COMMERCE INTELLIGENCE** addresses this challenge by implementing an end-to-end data engineering, business intelligence, and machine learning platform built on the authentic Olist Brazilian E-Commerce Public Dataset (`1,550,922` raw records). Using Python, Pandas, PostgreSQL (`omni_commerce_db`), Alembic, SQLAlchemy, FastAPI, Scikit-learn, and React + TypeScript, the system enforces strict relational integrity (`0` orphan foreign keys), eliminates multi-table revenue double counting, accelerates SQL analytics via an indexed materialized view (`mv_order_fact_summary`) and TTL caching, and serves three evaluated ML models across an 11-page responsive SaaS interface.

---

## 2. Introduction
Data visualization in commercial e-commerce requires far more than static charts: executive decision-makers depend on consistent KPI definitions, interactive filtering, transparent uncertainty bounds on forecasts, and clear separation between observed historical facts and model estimates. This project builds a production-style full-stack analytics application from raw dataset validation through database warehousing, machine learning modeling, REST API engineering, and browser-verified interactive visualization.

---

## 3. Problem Statement
Raw marketplace exports introduce four critical analytical risks:
1. **Fan-Out Double Counting:** Naive joins between `orders` (`99,441`), `order_items` (`112,650`), `payments` (`103,886`), and `reviews` (`99,224`) multiply order payments across line items.
2. **Order Status Distortion:** Including `canceled` (`625`) and `unavailable` (`609`) orders inflates sales figures.
3. **Referential & Structural Defects:** Duplicate geolocation points (`261,831` exact duplicates and `27` out-of-Brazil coordinates), shared `review_id`s across `814` records, and two unmapped product categories (`pc_gamer`, `portateis_cozinha_e_preparadores_de_alimentos`) break standard ETL loads.
4. **Lack of Predictive Forward Visibility:** Managers need RFM customer segmentation, chronological sales forecasting, and repeat-purchase risk scoring alongside descriptive dashboards.

---

## 4. Objectives
- Collect, validate, and clean all 9 Olist CSV files without altering original raw data.
- Design and populate a normalized 12-table PostgreSQL database with Alembic migrations and idempotent loading.
- Perform SQL-backed Exploratory Data Analysis (EDA) across sales, customers, products, deliveries, and reviews.
- Train, evaluate, and persist three leakage-free Scikit-learn models (`trained_models/*.joblib`).
- Build a modular FastAPI REST backend with Swagger documentation and sanitized error handling.
- Build an 11-page responsive React + TypeScript + Recharts web application.
- Verify accuracy, latency optimization, and end-to-end browser workflows through automated tests.

---

## 5. Existing System and Proposed System
- **Existing Ad-Hoc Analysis:** Static notebooks or spreadsheet pivots load raw CSVs into memory repeatedly, mix order statuses, ignore multi-payment/multi-item grain mismatches, and lack live interactive filtering or model serving.
- **Proposed System (OMNI-COMMERCE INTELLIGENCE):** Separates raw storage, reproducible Pandas preprocessing, normalized PostgreSQL warehousing with materialized views, cached FastAPI inference/analytics endpoints, and a code-split React SPA with global filters and paginated tables.

---

## 6. Dataset Description
- **Source:** Olist Brazilian E-Commerce Public Dataset (Kaggle: `olistbr/brazilian-ecommerce`), spanning September 2016 – October 2018.
- **9 Original Files (`1,550,922` raw rows):** `olist_customers_dataset.csv` (`99,441`), `olist_orders_dataset.csv` (`99,441`), `olist_order_items_dataset.csv` (`112,650`), `olist_products_dataset.csv` (`32,951`), `olist_sellers_dataset.csv` (`3,095`), `olist_order_payments_dataset.csv` (`103,886`), `olist_order_reviews_dataset.csv` (`99,224`), `olist_geolocation_dataset.csv` (`1,000,163`), and `product_category_name_translation.csv` (`71`).

---

## 7. System Architecture
The platform follows a four-tier architecture:
1. **Ingestion & ETL:** `dataset_validator.py` → `data_processing.py` → `db_loader.py`.
2. **PostgreSQL Storage:** `omni_commerce_db` (`12` tables + `mv_order_fact_summary`).
3. **API & ML Serving:** FastAPI (`app/main.py`) + `analytics_service.py` + `ml_inference_service.py`.
4. **Presentation Layer:** React 18 + Vite + Tailwind + Recharts SPA (`11` routes).

*(See [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) for Mermaid architecture, ETL, ML, and sequence diagrams.)*

---

## 8. Technologies Used
- **Backend:** Python `3.14` (`3.12` in Docker), FastAPI `0.139.2`, Uvicorn `0.51.0`, SQLAlchemy `2.0.46`, Alembic `1.20.1`, Pydantic `2.13.4`, `psycopg2-binary`.
- **Data Science & ML:** Pandas `3.0.6`, NumPy `2.5.2`, Scikit-learn `1.9.0`, Joblib `1.5.3`, Plotly `7.2.0`, Matplotlib `3.11.1`.
- **Database:** PostgreSQL `19` (local) / `16-alpine` (Docker Compose).
- **Frontend:** React `18.3.1`, TypeScript `5.7.2`, Vite `6.4.6`, Tailwind CSS `3.4.17`, Recharts `2.15.0`, Axios `1.7.9`, React Router `6.28.1`, Lucide React.
- **Testing & Deployment:** `pytest`, Vitest, React Testing Library, Playwright (Chrome), Docker & Nginx.

---

## 9. Database Design
The schema comprises 12 normalized tables (`product_categories`, `geolocation`, `customers`, `sellers`, `products`, `data_import_history`, `orders`, `order_items`, `payments`, `reviews`, `model_metrics`, `prediction_results`) managed by Alembic (`0001_initial_schema`, `0002_analytics_mview`). Key design choices include composite PK `(review_id, order_id)` for `reviews`, `VARCHAR(10)` zero-padded zip prefixes, and `mv_order_fact_summary` preserving `NULL` `payment_total` when payment rows are absent.

---

## 10. Data Preprocessing
Running `data_processing.py` produced `569,776` processed records across 9 CSVs while keeping all raw CSV SHA-256 checksums untouched (`raw_files_unchanged: True`):
- Added translations for `pc_gamer` and `portateis_cozinha_e_preparadores_de_alimentos` (`71` → `73` categories).
- Removed `261,831` exact geolocation duplicates and filtered `23` outside-Brazil outliers before aggregating into `19,015` median centroids.
- Preserved legitimate nulls (`2,965` undelivered dates, `610` uncategorized products) instead of replacing missing values with `0`.
- Loaded idempotently via `TEMP` staging + `COPY` + `ON CONFLICT DO NOTHING` (`0` orphan foreign keys across all 8 FK checks).

---

## 11. Exploratory Data Analysis
SQL-backed EDA (`eda.py`) established verified business baselines:
- **Revenue & Orders:** `R$ 15,422,461.77` total delivered payment revenue across `96,478` delivered orders (`96,477` with payment records; AOV `R$ 159.86`); `R$ 13,221,498.11` item GMV + `R$ 2,198,275.64` freight across `110,197` items.
- **Customers:** `93,358` delivered unique customers (`90,557` one-time vs `2,801` repeat = `3.00%` repeat rate; mean historical CLV `R$ 165.20`, median `R$ 107.78`).
- **Delivery & Reviews:** Mean delivery `12.56` days (median `10.22` days) vs `23.74` days estimated; `8.11%` (`7,826` orders) delivered late. Mean review score `4.086 / 5.0` overall (`4.156` delivered), falling from `4.32` (Early `>7d`) to `1.73` (Very Late `>7d`).

---

## 12. Machine Learning Methodology
1. **Customer Segmentation:** RFM features per `customer_unique_id` (`93,358` customers), 99.5% clipping, `log1p` transform, `StandardScaler`, and K-Means evaluated over `k=3..6`. Optimal **`k=4`** achieved Silhouette `0.3733` and Davies-Bouldin `0.7660`, isolating 100% of repeat buyers (`2,801`) into `Loyal Repeat Buyers` and identifying `High-Value Recent Buyers` (`29.68%` of customers driving `57.52%` of revenue).
2. **Sales Forecasting:** Continuous daily delivered revenue (`2017-01-05`..`2018-08-19`, `592` days) with causal `shift(1)` lags/rolling stats and chronological `394 / 85 / 85` Train/Val/Test split. **`Random Forest Regressor`** achieved Test `MAE = R$ 5,851.37`, `RMSE = R$ 7,425.65`, `MAPE = 18.03%`, outperforming Seasonal Naive (`RMSE R$ 9,706.97`, `MAPE 23.30%`) and Gradient Boosting (`RMSE R$ 10,639.02`).
3. **Customer Inactivity Risk:** Leakage-free observation cutoff `2018-02-28T23:59:59Z` excluding `<30d` history (`48,754` eligible: `48,214` inactive [`98.89%`] vs `540` returning [`1.11%`]), 75/25 stratified split. **`Logistic Regression (Balanced)`** achieved `ROC-AUC = 0.6107`, `Balanced Accuracy = 0.5813`, and `58.5%` returning-class recall (`79/135` vs `0/135` Dummy baseline). Explicitly documented as an experimental inactivity proxy, not verified churn.

---

## 13. Backend Implementation
The FastAPI backend (`app/main.py`) exposes 12 `/api/*` endpoints across 9 modular routers (`health`, `dashboard`, `sales`, `customers`, `products`, `delivery`, `reviews`, `segmentation`, `ml`), validated with Pydantic v2 schemas, structured JSON logging, CORS middleware, sanitized `400`/`422`/`503` error handlers, and `TTLCache` + `mv_order_fact_summary` optimization (reducing `dashboard_summary` cold latency `6.8x` from `5,545.12 ms` to `815.60 ms` and `delivery_overview` `11.7x` from `4,099.73 ms` to `349.16 ms`).

---

## 14. Frontend Implementation
The React `18` + TypeScript + Tailwind CSS frontend provides a collapsible dark-navy sidebar and 11 responsive pages (`Overview`, `Sales Analytics`, `Customer Intelligence`, `Customer Segmentation`, `Product Analytics`, `Delivery Analytics`, `Customer Reviews`, `ML Predictions`, `Model Performance`, `Data Insights`, `About Project`) with BRL (`R$`) formatting, Recharts charts, route-level `React.lazy` splitting (`85.90 kB` entry JS), and shared query deduplication.

---

## 15. Testing and Validation
Executed after final edits:
- **Backend `pytest -v`:** **29 / 29 PASSED** (`0` failures).
- **Frontend `npm run build` (`tsc -b && vite build`):** **PASSED** (`0` TypeScript errors, `0` chunk warnings).
- **Frontend `npm test` (`vitest run`):** **5 / 5 PASSED** (`0` failures).
- **Playwright Headless Chrome E2E (`e2e_playwright.py`):** **PASSED** across Workflows A–F, all 11 routes, and Desktop/Laptop/Tablet/Mobile viewports (`0` horizontal overflow, `0` console errors, `0` page errors).
- **Docker Note:** Dockerfiles, Compose manifests, and Nginx configs were created and validated structurally, but Docker Engine is not installed on the current host, so live container builds/runs remain pending on a Docker-enabled host.

---

## 16. Results and Discussion
The integrated platform reconciles `100%` against direct PostgreSQL queries (`R$ 15,422,461.77` revenue, `96,478` delivered orders, `93,358` customers, `R$ 159.86` AOV, `8.11%` late delivery). Key operational insights surfaced by the visualizations include: (1) late deliveries `>7d` cut review scores from `4.32` to `1.73`, (2) Olist's `3.00%` repeat rate drives extreme single-purchase dependency, and (3) `High-Value Recent Buyers` (`29.68%` of customers) generate `57.52%` of recognized revenue.

---

## 17. Limitations
- Historical 2016–2018 snapshot (no live transaction stream).
- Gross revenue only (no COGS or profit margin data).
- Inactivity model predicts a historical repeat-purchase proxy under `98.89%` class imbalance (`ROC-AUC = 0.6107`), not confirmed churn.
- No Portuguese NLP text sentiment classifier is deployed.
- Live Docker container verification pending Docker Engine availability.

---

## 18. Future Enhancements
- Category-level PostgreSQL materialized views for `<200ms` cold catalog queries.
- Portuguese NLP sentiment modeling on review comments.
- JWT authentication and role-guarded admin retraining/upload controls.
- Exogenous Brazilian retail holiday regressors for sales forecasting.

---

## 19. Conclusion
**OMNI-COMMERCE INTELLIGENCE** successfully integrates reproducible ETL, normalized PostgreSQL warehousing, three evaluated Scikit-learn models, a fast REST API, and an interactive 11-page React analytics workspace—delivering accurate, transparent, and actionable e-commerce intelligence.

---

## 20. References
1. Olist & André Sionek, *Brazilian E-Commerce Public Dataset by Olist*, Kaggle (`olistbr/brazilian-ecommerce`).
2. FastAPI Documentation — https://fastapi.tiangolo.com/
3. SQLAlchemy 2.0 & Alembic Documentation — https://docs.sqlalchemy.org/
4. Scikit-learn User Guide (KMeans, RandomForestRegressor, LogisticRegression) — https://scikit-learn.org/
5. React, TypeScript, Vite, Tailwind CSS, and Recharts Official Documentation.
