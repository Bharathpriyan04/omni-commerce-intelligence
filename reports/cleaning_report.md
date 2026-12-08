# Phase 3 Data Cleaning & Preprocessing Report

- **Generated (UTC):** 2026-12-07T15:32:37.660460+00:00
- **Original Raw CSVs Unchanged (SHA-256 Verified):** `True`
- **Total Raw Records:** `1,550,922`
- **Total Processed Records:** `569,776`
- **Net Difference:** `-981,146`

## 1. Raw vs Processed Row Counts

| Raw File | Processed File | Raw Rows | Processed Rows | Difference |
|---|---|---:|---:|---:|
| `product_category_name_translation.csv` | `product_categories.csv` | 71 | 73 | +2 |
| `olist_geolocation_dataset.csv` | `geolocation.csv` | 1,000,163 | 19,015 | -981,148 |
| `olist_customers_dataset.csv` | `customers.csv` | 99,441 | 99,441 | +0 |
| `olist_sellers_dataset.csv` | `sellers.csv` | 3,095 | 3,095 | +0 |
| `olist_products_dataset.csv` | `products.csv` | 32,951 | 32,951 | +0 |
| `olist_orders_dataset.csv` | `orders.csv` | 99,441 | 99,441 | +0 |
| `olist_order_items_dataset.csv` | `order_items.csv` | 112,650 | 112,650 | +0 |
| `olist_order_payments_dataset.csv` | `payments.csv` | 103,886 | 103,886 | +0 |
| `olist_order_reviews_dataset.csv` | `reviews.csv` | 99,224 | 99,224 | +0 |

## 2. Dataset-Specific Cleaning Decisions

### `product_categories.csv`
- **raw_rows:** `71`
- **cleaned_rows:** `73`
- **unmapped_categories_resolved:** `[{'product_category_name': 'pc_gamer', 'product_category_name_english': 'pc_gamer'}, {'product_category_name': 'portateis_cozinha_e_preparadores_de_alimentos', 'product_category_name_english': 'kitchen_appliances_and_food_preparers'}]`

### `geolocation.csv`
- **raw_rows:** `1000163`
- **exact_duplicates_removed:** `261831`
- **out_of_brazil_bbox_rows:** `27`
- **outlier_rows_excluded_before_median:** `23`
- **cleaned_rows:** `19015`
- **strategy:** `Removed exact duplicates, excluded out-of-Brazil coordinate outliers where valid points exist, and aggregated to one canonical median-centroid row per zip prefix with sample_count.`

### `customers.csv`
- **raw_rows:** `99441`
- **cleaned_rows:** `99441`
- **pk_duplicates_removed:** `0`

### `sellers.csv`
- **raw_rows:** `3095`
- **cleaned_rows:** `3095`
- **pk_duplicates_removed:** `0`

### `products.csv`
- **raw_rows:** `32951`
- **cleaned_rows:** `32951`
- **pk_duplicates_removed:** `0`
- **missing_category_preserved_null:** `610`
- **missing_weight_preserved_null:** `2`
- **zero_weight_products_flagged:** `4`

### `orders.csv`
- **raw_rows:** `99441`
- **cleaned_rows:** `99441`
- **pk_duplicates_removed:** `0`
- **order_status_distribution:** `{'delivered': 96478, 'shipped': 1107, 'canceled': 625, 'unavailable': 609, 'invoiced': 314, 'processing': 301, 'created': 5, 'approved': 2}`
- **delivered_orders_missing_delivery_date_flagged:** `8`
- **carrier_before_purchase_flagged:** `166`
- **delivered_before_purchase_flagged:** `0`

### `order_items.csv`
- **raw_rows:** `112650`
- **cleaned_rows:** `112650`
- **pk_duplicates_removed:** `0`

### `payments.csv`
- **raw_rows:** `103886`
- **cleaned_rows:** `103886`
- **pk_duplicates_removed:** `0`
- **not_defined_payment_types_preserved:** `3`
- **zero_value_payments_preserved:** `9`
- **zero_installment_payments_preserved:** `2`

### `reviews.csv`
- **raw_rows:** `99224`
- **cleaned_rows:** `99224`
- **duplicate_review_ids_across_orders_preserved:** `814`
- **composite_pk_duplicates_removed:** `0`

## 3. Business Rules Enforced

- Preserved all order statuses; revenue metrics must filter out canceled/unavailable orders.
- Aggregated order-level payments before joining order_items/reviews to avoid fan-out double counting.
- Preserved valid missing values (undelivered timestamps, missing product specs, optional review comments) as NULL instead of imputing 0.
- Preserved all 99,224 reviews using composite primary key (review_id, order_id).
- Resolved 2 unmapped categories (pc_gamer, portateis_cozinha_e_preparadores_de_alimentos) in product_categories.
- Deduplicated and outlier-filtered geolocation to 19,015 canonical zip-prefix centroids with sample_count.
