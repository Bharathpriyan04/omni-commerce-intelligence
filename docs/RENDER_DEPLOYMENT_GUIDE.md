# Render Free-Tier Deployment Guide — OMNI-COMMERCE INTELLIGENCE

This guide covers deploying **OMNI-COMMERCE INTELLIGENCE** for free on Render using the root [`render.yaml`](../render.yaml) Blueprint, pushing your repository to GitHub safely, and seeding the remote PostgreSQL database from your local machine.

---

## 1. Architecture on Render (Free Tier)

| Component | Render Service Type | Configuration in `render.yaml` | Free-Tier Resource Profile |
| :--- | :--- | :--- | :--- |
| **Frontend UI** | Static Site (`omni-commerce-web`) | `rootDir: frontend`, `buildCommand: npm install && npm run build`, `staticPublishPath: dist`, SPA rewrite `/* -> /index.html` | Global CDN, zero monthly cost |
| **Backend API** | Python Web Service (`omni-commerce-api`) | `runtime: python`, `.python-version` (`3.14`), `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`, `healthCheckPath: /api/health` | `512 MB` RAM (~279–309 MB measured RSS/peak locally with all 3 `.joblib` models loaded), spins down after 15 min idle (~30–60s cold start) |
| **Database** | Render PostgreSQL (`omni-commerce-db`) | `databaseName: omni_commerce_db`, `user: omni_user` | `1 GB` storage (~218 MB used by full Olist dataset + materialized view + indexes); **free instances expire after 30 days** |

> **Important Free Database Warning:** Render's Free PostgreSQL instances expire **30 days** after creation (followed by a short grace period before deletion). If you want permanent free PostgreSQL hosting beyond 30 days without re-seeding monthly, you can provision a free PostgreSQL database on **Neon** (`0.5 GB` free tier) or **Supabase** (`500 MB` free tier), both of which fit the `~218 MB` database, and paste its `postgresql://...` connection string into `DATABASE_URL` on `omni-commerce-api`.

---

## 2. Pre-Push Security & Repository Checklist

Before pushing to GitHub:
1. Verify `.env` and `datasets/` are excluded by `.gitignore`:
   ```powershell
   git check-ignore -v .env datasets/raw/olist_orders_dataset.csv datasets/processed/orders.csv
   ```
2. Verify all 3 ML model artifacts in `trained_models/` are included (`~3.54 MB` total, well below GitHub's 100 MB per-file limit):
   - `trained_models/customer_inactivity.joblib`
   - `trained_models/customer_segmentation.joblib`
   - `trained_models/sales_forecasting.joblib`
3. Never commit `POSTGRES_PASSWORD`, `DATABASE_URL` strings, or API tokens.

---

## 3. Publish to GitHub (`omni-commerce-intelligence`)

Once you have reviewed the file list and confirmed public repository creation on GitHub:

1. Create a **public** repository named `omni-commerce-intelligence` under your GitHub account (`Bharathpriyan04`) **without** initializing a README, license, or `.gitignore` on GitHub (since they already exist locally).
   - Recommended description: `An AI-powered e-commerce analytics platform with customer segmentation, sales forecasting, business intelligence dashboards, FastAPI and PostgreSQL.`
2. Commit and push from `D:\DV Project`:
   ```powershell
   cd "D:\DV Project"
   git add .
   git commit -m "chore: initial commit for Omni-Commerce Intelligence with Render Blueprint"
   git remote add origin https://github.com/Bharathpriyan04/omni-commerce-intelligence.git
   git push -u origin main
   ```

---

## 4. Deploy Blueprint on Render

1. Log in to [Render](https://dashboard.render.com/) using your GitHub account.
2. Click **New +** -> **Blueprint**.
3. Select the `Bharathpriyan04/omni-commerce-intelligence` repository (`branch: main`).
4. Render automatically detects `render.yaml` and proposes creating:
   - `omni-commerce-db` (PostgreSQL Free)
   - `omni-commerce-api` (Python Web Service Free)
   - `omni-commerce-web` (Static Site Free)
5. Click **Apply** and wait for the initial builds and deploys to finish.
   - `omni-commerce-api` automatically runs `cd backend && alembic upgrade head` on startup before launching `uvicorn` with `--workers 1`.
   - `FRONTEND_HOST` and `VITE_API_BASE_URL` are wired automatically between `omni-commerce-web` and `omni-commerce-api`.

---

## 5. Seed Remote PostgreSQL Database (Required First Time)

Render's Free Web Service plan does not provide an interactive dashboard shell, and large Olist CSVs (`datasets/processed/`, `62.43 MB`) are excluded from Git. Load the data once from your local machine using Render's **External Database URL**:

1. In Render Dashboard, open **`omni-commerce-db`** -> **Connect** -> copy the **External Database URL** (ensure SSL is enabled; append `?sslmode=require` if not already present).
2. In PowerShell on your local machine (do not save this URL into any tracked file):
   ```powershell
   cd "D:\DV Project\backend"
   $env:DATABASE_URL = "<PASTE_RENDER_EXTERNAL_DATABASE_URL>"
   alembic upgrade head
   python app/services/db_loader.py
   python app/utils/register_existing_models.py
   ```
   - `db_loader.py` is transactional and idempotent, refreshes `mv_order_fact_summary`, and verifies exact row counts and zero orphan foreign keys.
   - `register_existing_models.py` registers the 3 existing `.joblib` artifacts in `model_metrics` without retraining.
3. Clear the temporary session variable afterward:
   ```powershell
   Remove-Item Env:DATABASE_URL
   ```

---

## 6. Post-Deployment Verification

After seeding the database:
1. Open `https://<your-api-service>.onrender.com/api/health` and confirm:
   - `"status": "healthy"`
   - `"database": "connected"`
   - `"models_loaded": 3`
   *(Note: if the Free Web Service was idle for >15 minutes, the first request may take 30–60 seconds to wake up.)*
2. Open `https://<your-api-service>.onrender.com/api/dashboard/summary` and verify live Olist KPIs return non-zero PostgreSQL metrics.
3. Open your Render Static Site URL `https://<your-web-service>.onrender.com` and verify:
   - All 11 sidebar pages load without CORS or console errors.
   - Direct navigation/refresh on nested routes such as `/ml-predictions` works via Render's SPA rewrite (`/* -> /index.html`).
   - All 3 ML tabs (`Sales Forecasting`, `Customer Segmentation`, `Inactivity Risk (Experimental Proxy)`) return real predictions.
