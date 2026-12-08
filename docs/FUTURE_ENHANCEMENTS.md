# Future Enhancements

1. **Category-Level Materialized Views:** Pre-aggregate `mv_product_category_daily` in PostgreSQL to drop cold `/api/sales/overview` and `/api/products/overview` latencies below `200 ms`.
2. **Portuguese Review NLP:** Add a validated Portuguese sentiment / topic classifier (e.g., TF-IDF + Logistic Regression or BERTimbau) on `review_comment_message` for root-cause defect tagging.
3. **Authentication & Role-Based Access:** Add JWT authentication and role-guarded admin routes for live dataset upload and scheduled ML model retraining.
4. **Exogenous Holiday & Promo Regressors:** Incorporate Brazilian retail calendar events (Black Friday, Christmas, Mother's Day) into the sales forecasting pipeline.
5. **Automated CI/CD & Docker Registry Pipeline:** Run `pytest`, `vitest`, `vite build`, and `docker compose` smoke tests on every pull request.
