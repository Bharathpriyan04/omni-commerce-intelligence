# Frontend Documentation — React + TypeScript SPA

Source root: `frontend/src/` | Local README: [frontend/README.md](file:///d:/DV%20Project/frontend/README.md)

## 1. Design System & Architecture
- **Layout:** Collapsible dark-navy sidebar (`Sidebar.tsx`) + sticky light topbar (`Topbar.tsx`) with global filters (`start_date`, `end_date`, `state`, `category`), backend health badge, and slow-query telemetry bell (`>= 2.5s`).
- **Performance:** Route-level `React.lazy` + `Suspense` splitting (`85.90 kB` entry JS chunk), Rollup vendor chunking (`react-vendor`, `recharts-vendor`, `icons-vendor`), and shared `inflightRequests` + TTL query cache (`useApiQuery.ts`).
- **Formatting:** Brazilian Real (`R$`) formatting (`Intl.NumberFormat("pt-BR", { currency: "BRL" })`), accessible table pagination (`DataTable.tsx`), loading skeletons, empty states, and retryable error banners.

## 2. All 11 Application Pages

| # | Sidebar Item | Route | Key Visualizations & Controls |
|---|---|---|---|
| 1 | Overview | `/` | 6 KPI cards, monthly/daily trends, top categories, state bars, status/payments/frequency charts, live insights |
| 2 | Sales Analytics | `/sales` | Monthly area, daily line, top 12 categories, top 15 states, payment donut, order status bar |
| 3 | Customer Intelligence | `/customers` | Repeat vs one-time KPIs, purchase frequency & state bars, searchable paginated customer ledger |
| 4 | Customer Segmentation | `/segmentation` | Donut chart, customer vs revenue share grouped bars, RFM characteristics table |
| 5 | Product Analytics | `/products` | Category revenue & units charts, sortable (`revenue`/`units`/`price`/`review`) & paginated product table |
| 6 | Delivery Analytics | `/delivery` | Actual vs estimated delivery KPIs, state comparison grouped bar, delay bucket bar, state table |
| 7 | Customer Reviews | `/reviews` | Star rating distribution, delivery timeliness vs review score bar, category review table |
| 8 | ML Predictions | `/ml-predictions` | Forecast horizon selector (`7..90d`), historical vs forecast + 95% band, segment comparison, validated inactivity form + disclaimer |
| 9 | Model Performance | `/model-performance` | Forecasting MAE/RMSE/MAPE & Inactivity ROC-AUC/Balanced Acc charts + PostgreSQL registry table |
| 10 | Data Insights | `/insights` | Strictly separated historical PostgreSQL findings vs ML model estimates |
| 11 | About Project | `/about` | Architecture stack, business rules, and scope limitations |
