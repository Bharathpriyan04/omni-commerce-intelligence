# Project Limitations & Scope Boundaries

1. **Historical Dataset Only:** Data spans September 2016 – October 2018 from Kaggle's Olist archive; it is not a live production transaction feed.
2. **Revenue vs Net Profit:** Olist provides order payment and item/freight amounts without COGS, wholesale cost, or marketing spend, so financial metrics represent gross revenue rather than profit.
3. **Experimental Inactivity Proxy (Not Verified Churn):** Olist contains no subscription cancellation or confirmed churn flags. The inactivity model estimates likelihood of zero repeat orders in a 6-month post-cutoff window under `98.89%` single-period inactivity (`ROC-AUC = 0.6107`).
4. **Forecasting Assumptions:** Recursive daily projections (`1–90` days) exclude exogenous promotions (e.g., Black Friday) and widen uncertainty intervals over longer horizons.
5. **No NLP Sentiment Model:** Review analytics quantify numeric `1–5` star ratings and delivery-delay correlations without claiming Portuguese text sentiment classification.
6. **Cold Catalog Scan Latency:** Uncached first-hit queries on `/api/sales/overview` (`~7.1s`) and `/api/products/overview` (`~7.3s`) scan `112,650` line items before populating the `120s` TTL cache.
7. **Docker Execution Pending:** Docker configuration files are prepared, but live container builds/runs require a host with Docker Engine installed.
