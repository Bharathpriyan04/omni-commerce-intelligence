# Omni-Commerce Intelligence — Frontend

Enterprise SaaS business intelligence frontend built with **React 18**, **TypeScript**, **Vite**, **Tailwind CSS**, **Recharts**, **Axios**, **React Router**, and **Lucide React**.

## Features & Pages

1. **Overview** (`/`) — 6 executive KPI cards, monthly & daily revenue trends, category & state charts, order statuses, payment methods, customer purchase frequency, and calculated insights.
2. **Sales Analytics** (`/sales`) — Monthly & daily sales trajectories, category & state revenues, payment distribution, order status breakdown.
3. **Customer Intelligence** (`/customers`) — Total, repeat vs one-time customers, spend quantiles, frequency & geographic distributions, searchable paginated customer ledger.
4. **Customer Segmentation** (`/segmentation`) — Donut & bar visualizations + RFM metrics for all 4 K-Means customer segments.
5. **Product Analytics** (`/products`) — Top categories by revenue & units, sortable & paginated product table.
6. **Delivery Analytics** (`/delivery`) — Actual vs estimated delivery times, late delivery rates, state performance, and delay distribution.
7. **Customer Reviews** (`/reviews`) — Star rating distribution, delivery timeliness vs review score correlation, category scores.
8. **ML Predictions** (`/ml-predictions`) — Interactive horizon selector for Sales Forecasting, Customer Segmentation summary, and validated Customer Inactivity Risk scoring form (with explicit experimental proxy disclaimer).
9. **Model Performance** (`/model-performance`) — PostgreSQL `model_metrics` registry table and model comparison charts (MAE, RMSE, MAPE, Silhouette, ROC-AUC).
10. **Data Insights** (`/insights`) — Automated business insights clearly separating calculated PostgreSQL facts from ML projections.
11. **About Project** (`/about`) — Architecture, business rules, dataset scope, and limitations.

## Environment Setup

Copy `.env.example` to `.env` if you want to point directly to a separate FastAPI origin (by default in dev mode, `vite.config.ts` proxies `/api` requests to `http://127.0.0.1:8012`):

```bash
cp .env.example .env
```

## Commands

```bash
# Install dependencies
npm install

# Run TypeScript check + production build
npm run build

# Run Vitest + React Testing Library suite
npm test

# Start development server (with /api proxy)
npm run dev
```
