# Technical & Interview Project Highlights

- **Scale & Data Integrity:** Processed `1,550,922` raw Olist records (`9` CSVs) into `569,776` normalized records; resolved `2` unmapped categories, filtered `23` coordinate outliers across `1,000,163` geolocation rows, preserved `814` cross-order `review_id`s via composite PK `(review_id, order_id)`, and achieved `0` orphan foreign keys.
- **Zero Fan-Out Accounting:** Prevented multi-item payment inflation by aggregating `payments` at `order_id` grain prior to joins and strictly excluding `625` canceled and `609` unavailable orders from completed sales.
- **Measurable Performance Optimization:** Added PostgreSQL materialized view `mv_order_fact_summary` + covering indexes (`0002_analytics_mview`) + `120s` `TTLCache`, cutting `dashboard_summary` cold latency **6.8x** (`5,545 ms` → `815.6 ms`) and `delivery_overview` **11.7x** (`4,100 ms` → `349.2 ms`), with `< 0.1 ms` warm hits.
- **Frontend Engineering:** Cut initial JS entry chunk **9.2x** (`794.56 kB` → `85.90 kB`) via `React.lazy` route splitting, Rollup `manualChunks`, and shared in-flight request deduplication.
- **Honest ML Engineering:** Chronological `394/85/85` forecasting split beating Seasonal Naive (`MAPE 18.03%` vs `23.30%`), `k=4` RFM segmentation (`Silhouette 0.3733`), and leakage-free inactivity classification (`ROC-AUC 0.6107`) with transparent proxy disclaimers.
- **Full-Stack Verification:** `29/29` backend `pytest`, `5/5` frontend Vitest, zero-error TypeScript/Vite build, and Playwright Chrome E2E across 6 workflows and 4 responsive viewports.
