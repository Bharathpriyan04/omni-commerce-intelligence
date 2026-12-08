# Data Preprocessing Documentation

Source code: [data_processing.py](file:///d:/DV%20Project/backend/app/services/data_processing.py) & [dataset_validator.py](file:///d:/DV%20Project/backend/app/services/dataset_validator.py)

## 1. Raw Dataset Validation
All 9 original CSV files in `datasets/raw/` were verified (`utf-8-sig`, `,` delimiter, `1,550,922` total raw records, `0` datetime parse failures, `0` negative financial/dimension values) and never modified (`raw_files_unchanged: True`, SHA-256 verified).

## 2. Cleaning & Normalization Operations

| Dataset | Raw Rows | Processed Rows | Key Cleaning Actions |
|---|---:|---:|---|
| `product_category_name_translation.csv` → `product_categories.csv` | `71` | `73` | Added 2 unmapped categories (`pc_gamer`, `portateis_cozinha_e_preparadores_de_alimentos` → `kitchen_appliances_and_food_preparers`) |
| `olist_geolocation_dataset.csv` → `geolocation.csv` | `1,000,163` | `19,015` | Removed `261,831` exact duplicates, filtered `23` outside-Brazil coordinate outliers before computing median `(lat, lng)` centroids + `sample_count` |
| `olist_customers_dataset.csv` → `customers.csv` | `99,441` | `99,441` | Zero-padded 5-digit `customer_zip_code_prefix`, normalized city lowercase & state uppercase |
| `olist_sellers_dataset.csv` → `sellers.csv` | `3,095` | `3,095` | Zero-padded 5-digit `seller_zip_code_prefix`, normalized city lowercase & state uppercase |
| `olist_products_dataset.csv` → `products.csv` | `32,951` | `32,951` | Renamed `product_name_lenght` / `product_description_lenght` typos; preserved `610` missing categories and `2` missing dimensions as `NULL` |
| `olist_orders_dataset.csv` → `orders.csv` | `99,441` | `99,441` | Parsed UTC timestamps; preserved all 8 order statuses; kept legitimate undelivered nulls (`2,965`) as `NULL` |
| `olist_order_items_dataset.csv` → `order_items.csv` | `112,650` | `112,650` | Parsed UTC `shipping_limit_date`, validated `price >= 0` & `freight_value >= 0` |
| `olist_order_payments_dataset.csv` → `payments.csv` | `103,886` | `103,886` | Normalized `payment_type`; preserved `3` `not_defined` and `9` zero-value records transparently |
| `olist_order_reviews_dataset.csv` → `reviews.csv` | `99,224` | `99,224` | Preserved all `814` shared `review_id`s across distinct orders via composite key `(review_id, order_id)`; normalized whitespace-only comments to `NULL` |
