# Viva Questions & Answers

**Q1. Why did you exclude canceled and unavailable orders from revenue?**  
A: Canceled (`625`) and unavailable (`609`) orders do not represent fulfilled sales. Including them would overstate realized revenue, so completed revenue strictly filters to `order_status = 'delivered'` (`96,478` orders).

**Q2. How did you prevent double counting when joining `orders`, `order_items`, and `payments`?**  
A: An order can have multiple line items and multiple payment installments/methods. Joining `order_items` and `payments` directly multiplies payment amounts by item count. We aggregate `payments` per `order_id` first (both in SQL CTEs and in `mv_order_fact_summary`) before joining.

**Q3. How did you handle the `1,000,163` geolocation rows and the `814` duplicate `review_id`s?**  
A: For `geolocation`, we removed `261,831` exact duplicates, filtered `23` outside-Brazil coordinate outliers, and computed one median `(lat, lng)` centroid per zip-code prefix (`19,015` rows). For `reviews`, because the same `review_id` can link to multiple orders in Olist, we used a composite primary key `(review_id, order_id)` preserving all `99,224` reviews.

**Q4. Why did you use chronological splitting instead of `train_test_split` for sales forecasting?**  
A: Random splitting leaks future temporal patterns into training data. We sorted `592` daily observations chronologically (`394` train / `85` validation / `85` test) and used `shift(1)` prior to rolling windows so no target-day information enters features.

**Q5. Why is the inactivity model called an "experimental inactivity proxy" instead of churn prediction?**  
A: Olist has no subscription cancellations or verified churn labels, and `~97%` of customers purchase only once. Using a strict observation cutoff (`2018-02-28`) and a 6-month future window (`48,754` eligible customers, `98.89%` single-period inactivity), the model estimates historical repeat-purchase likelihood (`ROC-AUC = 0.6107`), not confirmed churn.

**Q6. What caused the `R$ 0.01` AOV difference during Phase 8 optimization, and how did you fix it?**  
A: One delivered order out of `96,478` had no payment record. Coalescing `NULL` to `0.0` in `mv_order_fact_summary` shifted `AVG` from `159.86` (over `96,477` paid orders) to `159.85` (over `96,478`). Preserving `NULL` for missing payments in the materialized view restored exact `R$ 159.86` parity.

**Q7. How did you optimize backend and frontend performance?**  
A: On the backend, `mv_order_fact_summary` + indexes + `120s` `TTLCache` cut `dashboard_summary` cold latency `6.8x` (`5.55s` → `0.82s`). On the frontend, `React.lazy`, Rollup `manualChunks`, and `inflightRequests` deduplication cut the entry bundle `9.2x` (`794.56 kB` → `85.90 kB`).
