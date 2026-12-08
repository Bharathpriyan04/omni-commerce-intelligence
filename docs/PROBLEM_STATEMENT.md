# Problem Statement

## Background
Modern e-commerce marketplaces capture granular data across disparate tables—customers, orders, order items, products, sellers, payments, geolocation coordinates, and reviews. However, raw CSV dumps suffer from structural and analytical challenges that prevent reliable business decision-making:

1. **Multi-Grain Join Fan-Out:** Joining `orders` (`99,441`) directly with `order_items` (`112,650`), `payments` (`103,886`), and `reviews` (`99,224`) inflates revenue and order counts when orders contain multiple items or split payments.
2. **Status & Financial Ambiguity:** Mixing `canceled` (`625`) and `unavailable` (`609`) orders with `delivered` (`96,478`) orders distorts recognized sales revenue.
3. **Raw Data Quality Defects:** Duplicate geolocation rows (`261,831` exact duplicates + `27` out-of-Brazil coordinate anomalies across `1,000,163` records), duplicate `review_id`s across distinct orders (`814`), and unmapped product categories (`pc_gamer`, `portateis_cozinha_e_preparadores_de_alimentos`) break naive database imports.
4. **Lack of Predictive Forward Visibility:** Descriptive totals alone do not explain customer value concentration, future daily revenue trajectory, or repeat-purchase risk.

## Objective
Design and implement a unified, reproducible platform that enforces strict relational integrity, eliminates aggregation errors, delivers interactive visual analytics across 11 specialized views, and integrates honestly evaluated machine learning models.
