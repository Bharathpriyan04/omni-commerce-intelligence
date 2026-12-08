# Data Quality Comparison: Raw vs Processed

## 1. Missing Values Comparison

| Processed File | Raw Nulls (Total) | Processed Nulls (Total) | Preserved/Resolved Null Columns |
|---|---:|---:|---|
| `product_categories.csv` | 0 | 0 | `None` |
| `geolocation.csv` | 0 | 0 | `None` |
| `customers.csv` | 0 | 0 | `None` |
| `sellers.csv` | 0 | 0 | `None` |
| `products.csv` | 2,448 | 2,448 | `{'product_category_name': 610, 'product_name_length': 610, 'product_description_length': 610, 'product_photos_qty': 610, 'product_weight_g': 2, 'product_length_cm': 2, 'product_height_cm': 2, 'product_width_cm': 2}` |
| `orders.csv` | 4,908 | 4,908 | `{'order_approved_at': 160, 'order_delivered_carrier_date': 1783, 'order_delivered_customer_date': 2965}` |
| `order_items.csv` | 0 | 0 | `None` |
| `payments.csv` | 0 | 0 | `None` |
| `reviews.csv` | 145,903 | 145,932 | `{'review_comment_title': 87658, 'review_comment_message': 58274}` |

## 2. Notes on Null Preservation & Normalization

- **Orders:** `order_approved_at` (160), `order_delivered_carrier_date` (1,783), and `order_delivered_customer_date` (2,965) remain `NULL` where events did not occur; no synthetic dates were fabricated.
- **Products:** 610 products with missing category/title/description/photos and 2 products with missing physical dimensions keep `NULL` rather than artificial `0` values. The 2 unmapped categories (`pc_gamer`, `portateis_cozinha_e_preparadores_de_alimentos`) were added to `product_categories.csv` (+2 rows).
- **Reviews:** Empty whitespace-only comment fields were normalized to `NULL`; all 99,224 review records remain intact via `(review_id, order_id)`.
- **Geolocation:** 1,000,163 raw points (containing 261,831 exact duplicates and 31 outside-Brazil coordinates) were cleaned and aggregated into 19,015 canonical zip-prefix centroids with `sample_count`.
