# 5–7 Minute Project Demonstration Script

## 0:00 – 0:45 | Introduction & Architecture
- Introduce **OMNI-COMMERCE INTELLIGENCE**, an AI-powered analytics platform built on the real Olist Brazilian E-Commerce dataset (`1.55M` raw rows across 9 CSVs stored in PostgreSQL `omni_commerce_db`).
- Highlight the stack: **PostgreSQL + Alembic + FastAPI + Scikit-learn + React/TypeScript/Tailwind/Recharts**.

## 0:45 – 2:15 | Executive Overview & Live Filtering
- Open `Overview` (`/`): point out the 6 live KPIs (`R$ 15,422,461.77` revenue, `96,478` delivered orders, `93,358` customers, `R$ 159.86` AOV, `8.11%` late delivery, `4.16` review score) and note that canceled/unavailable orders are excluded from revenue.
- Select **State = SP** and a **2018 date range** in the top filter bar; show all KPIs and charts update dynamically from PostgreSQL, then click **Reset**.

## 2:15 – 3:30 | Logistics & Review Insights (Business Story)
- Click **Delivery Analytics** (`/delivery`): compare actual (`12.56` days) vs estimated (`23.74` days) lead times and highlight regional contrast (`SP` ~`5.89%` late vs `BA` ~`14.04%` late).
- Click **Customer Reviews** (`/reviews`): show the **Delivery Timeliness vs Review Score** chart demonstrating how scores drop from `4.32 ★` (early) to `1.73 ★` when delayed `>7` days.

## 3:30 – 5:15 | Machine Learning Lab & Predictions
- Click **Customer Segmentation** (`/segmentation`): show the 4 K-Means clusters (`k=4`, Silhouette `0.3733`), highlighting how `High-Value Recent Buyers` (`29.68%`) generate `57.52%` of revenue while `Loyal Repeat Buyers` (`3.00%`) capture 100% of repeat purchasers.
- Click **ML Predictions** (`/ml-predictions`):
  - Switch the **Sales Forecast Horizon** from `30` to `14` days; point out the dashed forecast line + 95% confidence band and Random Forest metrics (`MAE R$ 5,851.37`, `MAPE 18.03%`).
  - Submit the **Customer Inactivity Risk** form and emphasize the amber disclaimer: it predicts a *historical inactivity proxy*, not verified churn.

## 5:15 – 6:15 | Model Registry, Data Insights & Closing
- Open **Model Performance** (`/model-performance`) showing live metrics from PostgreSQL `model_metrics`, and **Data Insights** (`/insights`) contrasting historical SQL findings with ML projections.
- Mention Swagger `/docs` and automated test coverage (`29` backend `pytest`, `5` Vitest, Playwright E2E).
