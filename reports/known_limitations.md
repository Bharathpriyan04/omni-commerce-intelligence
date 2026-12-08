# Known Limitations & Scope Boundaries

1. **Historical Static Dataset (Not Live Telemetry):**
   - Data comes from the historical Olist Brazilian E-Commerce Public Dataset (September 2016 – October 2018). The platform does not ingest live e-commerce transactions.
2. **Gross Revenue vs Profit:**
   - Olist does not provide COGS, supplier wholesale pricing, or marketing acquisition costs. Monetary metrics reflect customer payment value or line-item price, not net profit.
3. **Experimental Inactivity Risk Proxy (Not Verified Churn):**
   - Olist has no subscription cancellation or confirmed churn flags. The inactivity classifier predicts whether a customer with prior history placed zero delivered orders in a subsequent ~182-day window under severe class imbalance (`98.89%` single-period inactivity, `ROC-AUC = 0.6107`).
4. **Sales Forecasting Horizon & Exogenous Events:**
   - Multi-step recursive forecasts (1–90 days) rely on predicted lags and exclude exogenous promo calendars (e.g., Black Friday) or macroeconomic shifts, causing uncertainty intervals to widen over longer horizons.
5. **Cold Category / Product Aggregation Latency:**
   - While `dashboard_summary` (`815.60 ms`) and `delivery_overview` (`349.16 ms`) are sub-second cold and `< 0.1 ms` warm-cached, uncached full-catalog scans on `sales_overview` (`~7.1s`) and `products_overview` (`~7.3s`) still scan `order_items` (`112,650` rows) on first request before TTL caching takes effect.
6. **Review Text Scope:**
   - Review analytics reflect numeric `1–5` star ratings and delivery-delay correlations; Portuguese free-text review comments are stored in PostgreSQL but no NLP sentiment classifier is claimed or deployed.
