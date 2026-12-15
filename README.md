# OMNI-COMMERCE INTELLIGENCE

**An AI-Powered E-Commerce Business Analytics, Customer Behaviour and Sales Intelligence Platform**

Built on the authentic **Olist Brazilian E-Commerce Public Dataset** (`1,550,922` raw records across 9 CSV files), **PostgreSQL 19**, **Python FastAPI**, **Scikit-learn**, and **React + TypeScript + Tailwind CSS**.

---

## 1. Overview & Problem Statement

E-commerce marketplaces accumulate large volumes of fragmented transactional records across orders, line items, payments, products, sellers, deliveries, and customer reviews. Without unified normalization, fan-out-safe SQL aggregation, and transparent analytical modeling, managers struggle to answer core revenue, logistics, and customer-retention questions.

**OMNI-COMMERCE INTELLIGENCE** transforms raw Olist CSV files into an end-to-end decision-support web platform combining:
- Reproducible data validation, cleaning, and PostgreSQL warehousing (`omni_commerce_db`).
- SQL-backed business intelligence dashboards with global filters (`start_date`, `end_date`, `category`, `state`, `order_status`).
- Three evaluated Scikit-learn ML models (RFM K-Means Segmentation, Chronological Daily Revenue Forecasting, and Leakage-Free Customer Inactivity Risk Prediction).

---

## 2. Key Features

- **Data Engineering Pipeline:** Automated ZIP extraction, encoding/delimiter detection, outlier-filtered geolocation centroids (`1,000,163` → `19,015` zip prefixes), resolution of 2 unmapped categories, composite review keying `(review_id, order_id)`, and idempotent `COPY` + `ON CONFLICT DO NOTHING` PostgreSQL loading.
- **PostgreSQL Optimization:** Normalized 12-table Alembic schema plus indexed materialized view `mv_order_fact_summary` (`99,441` rows) and `120s` TTL cache reducing cold `dashboard_summary` latency from `5,545.12 ms` to `815.60 ms` (`0.08 ms` warm).
- **13-Page React Dashboard (light and dark themes):** Collapsible dark-navy sidebar, theme toggle, 3D (React Three Fiber) views with 2D table alternatives, CSV/Excel/PDF exports, BRL (`R$`) formatting, Recharts visualizations, sortable/paginated tables, and responsive Desktop/Laptop/Tablet/Mobile layouts.
- **Honest Machine Learning Integration:** Saved Joblib pipelines served through FastAPI `/api/ml/*` endpoints without retraining on requests or exposing filesystem paths.

---

## 3. Dataset Description

- **Source:** [Olist Brazilian E-Commerce Public Dataset (Kaggle)](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce)
- **Raw Volume:** `9` CSV files (`1,550,922` total raw records; `569,776` processed records after geolocation deduplication & centroid aggregation).
- **Time Span:** September 2016 – October 2018 (`99,441` total orders; `96,478` `delivered` orders; `R$ 15,422,461.77` completed payment revenue; `93,358` delivered unique customers).
- **Business Rules:** Canceled (`625`) and unavailable (`609`) orders are strictly excluded from completed revenue; order payments are aggregated per `order_id` prior to multi-table joins.

---

## 4. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React `18.3`, TypeScript `5.7`, Vite `6.4`, Tailwind CSS `3.4`, Recharts `2.15`, Axios `1.7`, React Router `6.28`, Lucide React |
| **Backend API** | Python `3.14` (local) / `3.12` (Docker), FastAPI `0.139.2`, Uvicorn, Pydantic v2, SQLAlchemy `2.0.46`, Alembic `1.20.1` |
| **Database** | PostgreSQL `19` (local) / `16-alpine` (Docker Compose) |
| **Data Science & ML** | Pandas `3.0.6`, NumPy `2.5.2`, Scikit-learn `1.9.0`, Joblib `1.5.3`, Plotly `7.2.0`, Matplotlib |
| **Testing & Containers** | `pytest`, `httpx` / FastAPI `TestClient`, Vitest, React Testing Library, Playwright (headless Chrome), Docker & Nginx |

---

## 5. System Architecture

```mermaid
flowchart LR
    Raw["Olist Raw CSVs (datasets/raw)"] --> Clean["Pandas Cleaning Pipeline (data_processing.py)"]
    Clean --> Proc["Processed CSVs (datasets/processed)"]
    Proc --> Loader["Transactional Idempotent Loader (db_loader.py)"]
    Loader --> PG[("PostgreSQL: omni_commerce_db + mv_order_fact_summary")]
    PG --> MLTrain["ML Training & EDA (eda.py, segmentation.py, forecasting.py, churn.py)"]
    MLTrain --> Models["Saved Joblib Artifacts (trained_models/)"]
    PG --> API["FastAPI Backend (uvicorn app.main:app)"]
    Models --> API
    API --> UI["React + TypeScript + Recharts Frontend"]
```

For full diagrams, see [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) and [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md).

---

## 6. Database Design & Machine Learning Summary

- **12 Normalized Tables:** `product_categories`, `geolocation`, `customers`, `sellers`, `products`, `data_import_history`, `orders`, `order_items`, `payments`, `reviews`, `model_metrics`, `prediction_results` + `mv_order_fact_summary`.
- **Machine Learning Models (`trained_models/`):**
  1. **Customer Segmentation (`KMeans, k=4`):** Clustered `93,358` unique customers on RFM (`Silhouette = 0.3733`, `Davies-Bouldin = 0.7660`).
  2. **Sales Forecasting (`Random Forest Regressor`):** Chronological daily revenue (`592` days, `2017-01-05` to `2018-08-19`; `394` train / `85` val / `85` test) achieving Test `MAE = R$ 5,851.37`, `RMSE = R$ 7,425.65`, `MAPE = 18.03%` (outperforming Seasonal Naive RMSE `R$ 9,706.97`).
  3. **Customer Inactivity Risk (`Logistic Regression Balanced`):** Leakage-free cutoff `2018-02-28` (`48,754` eligible customers, `>= 30d` pre-cutoff history, ~182-day future window) achieving Test `ROC-AUC = 0.6107`, `Balanced Accuracy = 0.5813`. *Note: Experimental historical inactivity proxy only — not verified customer churn.*

---

## 7. Backend API & Frontend Modules

* **API Endpoints (`/api`):** `/api/health`, `/api/dashboard/summary`, `/api/sales/overview`, `/api/customers/overview`, `/api/products/overview`, `/api/delivery/overview`, `/api/reviews/overview`, `/api/segmentation/summary`, `/api/ml/forecast`, `/api/ml/segments`, `POST /api/ml/inactivity/predict`, `/api/ml/models`, plus Swagger at `/docs`.
* **Added endpoints:** `/api/audit/kpis` (KPI reconciliation against independent SQL), `/api/marketing/funnel`, `/api/data/status`, `/api/export/{kpis|monthly-sales|category-revenue|state-revenue|marketing-origin|kpi-audit}.{csv|xlsx|pdf}`, and admin-only `POST /api/auth/login`, `POST /api/data/refresh`, `POST /api/data/upload/marketing-funnel`.
* **Security model:** dashboards are public and read-only. Admin actions need a bearer token from `/api/auth/login` (bcrypt hash + signed JWT, per-IP rate limiting, locked unless `APP_SECRET_KEY` (32+ chars) and `ADMIN_PASSWORD_HASH` are set). CORS is limited to configured origins and GET/POST/OPTIONS.
* **13 Frontend Pages:**
  1. Overview (`/`)
  2. Sales Analytics (`/sales`)
  3. Customer Intelligence (`/customers`)
  4. Customer Segmentation (`/segmentation`)
  5. Product Analytics (`/products`)
  6. Delivery Analytics (`/delivery`)
  7. Customer Reviews (`/reviews`)
  8. ML Predictions (`/ml-predictions`)
  9. Model Performance (`/model-performance`)
  10. Data Insights (`/insights`)
  11. Marketing Funnel (`/marketing`)
  12. Data & Quality (`/data`) - KPI reconciliation, row counts, import history, admin tools
  13. About Project (`/about`)

---

## 8. Installation & Local Execution

### Prerequisites
- Python `3.12+`, Node.js `20+`, PostgreSQL `16+`
- Raw Olist CSV files placed in `datasets/raw/`

### Setup & Run
```bash
# 1. Configure environment
cp .env.example .env
# Edit .env with your POSTGRES_PASSWORD and APP_SECRET_KEY

# 2. Install backend dependencies & run migrations
cd backend
pip install -r requirements.txt
alembic upgrade head

# 3. Run data cleaning & load PostgreSQL (first time)
python app/services/data_processing.py
python app/services/db_loader.py

# 4. Start FastAPI backend (Terminal 1)
uvicorn app.main:app --host 127.0.0.1 --port 8012

# 5. Install & start React frontend (Terminal 2)
cd ../frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173` (UI) and `http://127.0.0.1:8012/docs` (Swagger).

---

## 9. Docker Execution (Target Docker Host)

> **Environment Note:** Docker Desktop / Docker Engine was not installed on the development machine, so Docker runtime execution has not yet been tested live on this host. See [docs/DOCKER_SETUP.md](docs/DOCKER_SETUP.md) and [docs/DOCKER_VERIFICATION_REPORT.md](docs/DOCKER_VERIFICATION_REPORT.md).

```bash
cp .env.example .env
docker compose build
docker compose up -d
docker compose exec backend python app/services/db_loader.py
docker compose exec backend python app/utils/register_existing_models.py
```

---

## 10. Testing Instructions

```bash
# Backend tests (need the loaded database; 2 known failures expect 99,224 reviews, the data has 100,000)
cd backend && pytest -v

# Frontend TypeScript + production build + Vitest (13 tests)
cd frontend && npm run build && npm test

# Cross-platform end-to-end suite (starts API + preview itself; see header of the file)
VITE_API_BASE_URL=http://127.0.0.1:8012 npm --prefix frontend run build
python tests/e2e_stack.py

# Original Windows-only suite (hard-coded to the first dataset snapshot)
python tests/e2e_playwright.py
```

---

## 11. Screenshots

*Screenshots have not been captured automatically; interactive HTML & PNG EDA/ML charts are available in `reports/visualizations/`.*
- `[Placeholder: Executive Overview Dashboard Screenshot]`
- `[Placeholder: Customer Segmentation & ML Predictions Screenshot]`
- `[Placeholder: Delivery & Customer Reviews Analytics Screenshot]`

---

## 12. Limitations & Future Enhancements

- Historical static Olist dataset (2016–2018); not live transaction streaming.
- Gross revenue only (no COGS/margin data).
- Inactivity model predicts historical purchasing inactivity under `98.89%` class imbalance, not verified churn.
- Full details: [docs/PROJECT_LIMITATIONS.md](docs/PROJECT_LIMITATIONS.md) and [docs/FUTURE_ENHANCEMENTS.md](docs/FUTURE_ENHANCEMENTS.md).
