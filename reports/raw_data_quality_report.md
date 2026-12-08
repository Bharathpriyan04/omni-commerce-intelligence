# Raw Olist Dataset Validation & Data Quality Report

- **Generated (UTC):** 2026-12-07T15:18:12.617462+00:00
- **Raw Directory:** `D:\DV Project\datasets\raw`
- **All 9 Required Files Present:** `True`
- **Total Raw Records Across All Files:** `1,550,922`

## 1. File Inventory & Schema Validation

| File | Rows | Cols | Encoding | Delimiter | Schema Valid | Exact Dups | PK Dups |
|---|---:|---:|---|---|---|---:|---:|
| `olist_customers_dataset.csv` | 99,441 | 5 | `utf-8-sig` | `,` | `True` | 0 | 0 |
| `olist_orders_dataset.csv` | 99,441 | 8 | `utf-8-sig` | `,` | `True` | 0 | 0 |
| `olist_order_items_dataset.csv` | 112,650 | 7 | `utf-8-sig` | `,` | `True` | 0 | 0 |
| `olist_products_dataset.csv` | 32,951 | 9 | `utf-8-sig` | `,` | `True` | 0 | 0 |
| `olist_sellers_dataset.csv` | 3,095 | 4 | `utf-8-sig` | `,` | `True` | 0 | 0 |
| `olist_order_payments_dataset.csv` | 103,886 | 5 | `utf-8-sig` | `,` | `True` | 0 | 0 |
| `olist_order_reviews_dataset.csv` | 99,224 | 7 | `utf-8-sig` | `,` | `True` | 0 | 0 |
| `olist_geolocation_dataset.csv` | 1,000,163 | 5 | `utf-8-sig` | `,` | `True` | 261,831 | N/A |
| `product_category_name_translation.csv` | 71 | 2 | `utf-8-sig` | `,` | `True` | 0 | 0 |

## 2. Missing Values & Anomaly Summary

### `olist_customers_dataset.csv`
- No missing values.

### `olist_orders_dataset.csv`
- Missing `order_approved_at`: 160 (0.1609%)
- Missing `order_delivered_carrier_date`: 1,783 (1.793%)
- Missing `order_delivered_customer_date`: 2,965 (2.9817%)

### `olist_order_items_dataset.csv`
- No missing values.

### `olist_products_dataset.csv`
- Missing `product_category_name`: 610 (1.8512%)
- Missing `product_name_lenght`: 610 (1.8512%)
- Missing `product_description_lenght`: 610 (1.8512%)
- Missing `product_photos_qty`: 610 (1.8512%)
- Missing `product_weight_g`: 2 (0.0061%)
- Missing `product_length_cm`: 2 (0.0061%)
- Missing `product_height_cm`: 2 (0.0061%)
- Missing `product_width_cm`: 2 (0.0061%)

### `olist_sellers_dataset.csv`
- No missing values.

### `olist_order_payments_dataset.csv`
- No missing values.

### `olist_order_reviews_dataset.csv`
- Missing `review_comment_title`: 87,656 (88.3415%)
- Missing `review_comment_message`: 58,247 (58.7025%)

### `olist_geolocation_dataset.csv`
- No missing values.

### `product_category_name_translation.csv`
- No missing values.

## 3. Cross-Table Foreign-Key Integrity

| Child Table.Column | Parent Table.Column | Distinct Child Values | Orphan Values |
|---|---|---:|---:|
| `olist_orders_dataset.csv.customer_id` | `olist_customers_dataset.csv.customer_id` | 99,441 | 0 |
| `olist_order_items_dataset.csv.order_id` | `olist_orders_dataset.csv.order_id` | 98,666 | 0 |
| `olist_order_items_dataset.csv.product_id` | `olist_products_dataset.csv.product_id` | 32,951 | 0 |
| `olist_order_items_dataset.csv.seller_id` | `olist_sellers_dataset.csv.seller_id` | 3,095 | 0 |
| `olist_order_payments_dataset.csv.order_id` | `olist_orders_dataset.csv.order_id` | 99,440 | 0 |
| `olist_order_reviews_dataset.csv.order_id` | `olist_orders_dataset.csv.order_id` | 98,673 | 0 |
| `olist_products_dataset.csv.product_category_name` | `product_category_name_translation.csv.product_category_name` | 73 | 2 |

## 4. Raw Domain Distribution Checks

- **order_status_counts:** `{'delivered': 96478, 'shipped': 1107, 'canceled': 625, 'unavailable': 609, 'invoiced': 314, 'processing': 301, 'created': 5, 'approved': 2}`
- **duplicate_review_ids:** `814`
- **review_score_counts:** `{'5': 57328, '4': 19142, '1': 11424, '3': 8179, '2': 3151}`
- **payment_type_counts:** `{'credit_card': 76795, 'boleto': 19784, 'voucher': 5775, 'debit_card': 1529, 'not_defined': 3}`
- **zero_value_payments:** `9`
- **geolocation_unique_zip_prefixes:** `19015`
