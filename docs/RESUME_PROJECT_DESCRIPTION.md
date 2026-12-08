# Resume-Ready Project Description

**OMNI-COMMERCE INTELLIGENCE — AI-Powered E-Commerce Analytics & ML Platform**  
*Python, FastAPI, PostgreSQL, SQLAlchemy, Alembic, Scikit-learn, Pandas, React, TypeScript, Tailwind CSS, Recharts, Docker*

- Engineered an end-to-end ETL and PostgreSQL data warehouse for `1.55M` raw Olist e-commerce records (`9` datasets), implementing idempotent `COPY`/upsert loading, composite-key deduplication, and `0` foreign-key orphans.
- Optimized multi-table analytical queries using an indexed PostgreSQL materialized view (`mv_order_fact_summary`) and TTL caching, accelerating executive dashboard and delivery queries by **6.8x–11.7x** while maintaining exact penny-level revenue parity (`R$ 15.42M`).
- Built and evaluated three Scikit-learn pipelines served via FastAPI REST endpoints: RFM + K-Means customer segmentation (`k=4`, `93,358` customers), chronological Random Forest daily revenue forecasting (`MAPE 18.03%`), and leakage-free customer inactivity risk scoring (`ROC-AUC 0.6107`).
- Developed an 11-page responsive React + TypeScript SaaS dashboard with code-split routes (`85.9 kB` entry bundle), global date/state/category filters, paginated tables, and automated verification (`29` `pytest`, `5` Vitest, Playwright Chrome E2E).
