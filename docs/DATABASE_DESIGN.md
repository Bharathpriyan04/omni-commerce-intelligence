# Database Design — PostgreSQL (`omni_commerce_db`)

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    customers ||--o{ orders : places
    data_import_history ||--o{ orders : tracks
    orders ||--|{ order_items : contains
    orders ||--|{ payments : paid_by
    orders ||--o{ reviews : receives
    products ||--o{ order_items : included_in
    sellers ||--o{ order_items : fulfills
    product_categories ||--o{ products : classifies
    model_metrics ||--o{ prediction_results : produces

    customers {
        varchar customer_id PK
        varchar customer_unique_id
        varchar customer_zip_code_prefix
        varchar customer_city
        varchar customer_state
    }
    orders {
        varchar order_id PK
        varchar customer_id FK
        varchar order_status
        timestamptz order_purchase_timestamp
        timestamptz order_approved_at
        timestamptz order_delivered_carrier_date
        timestamptz order_delivered_customer_date
        timestamptz order_estimated_delivery_date
        int import_batch_id FK
    }
    order_items {
        varchar order_id PK,FK
        int order_item_id PK
        varchar product_id FK
        varchar seller_id FK
        timestamptz shipping_limit_date
        numeric price
        numeric freight_value
    }
    payments {
        varchar order_id PK,FK
        int payment_sequential PK
        varchar payment_type
        int payment_installments
        numeric payment_value
    }
    reviews {
        varchar review_id PK
        varchar order_id PK,FK
        int review_score
        text review_comment_title
        text review_comment_message
        timestamptz review_creation_date
        timestamptz review_answer_timestamp
    }
    products {
        varchar product_id PK
        varchar product_category_name FK
        int product_name_length
        int product_description_length
        int product_photos_qty
        numeric product_weight_g
        numeric product_length_cm
        numeric product_height_cm
        numeric product_width_cm
    }
    product_categories {
        varchar product_category_name PK
        varchar product_category_name_english
    }
    sellers {
        varchar seller_id PK
        varchar seller_zip_code_prefix
        varchar seller_city
        varchar seller_state
    }
    geolocation {
        varchar geolocation_zip_code_prefix PK
        float geolocation_lat
        float geolocation_lng
        varchar geolocation_city
        varchar geolocation_state
        int sample_count
    }
    data_import_history {
        int id PK
        varchar dataset_source
        varchar import_hash UK
        timestamptz imported_at
        varchar status
        int total_raw_records
        int total_cleaned_records
        int records_removed
        jsonb quality_report_json
    }
    model_metrics {
        int id PK
        varchar model_name
        varchar model_type
        varchar model_version
        timestamptz dataset_cutoff
        timestamptz trained_at
        varchar status
        varchar artifact_path
        jsonb metrics_json
        jsonb parameters_json
        bool is_active
    }
    prediction_results {
        int id PK
        int model_metric_id FK
        varchar prediction_type
        varchar entity_id
        varchar predicted_label
        float predicted_score
        float lower_bound
        float upper_bound
        jsonb details_json
        timestamptz created_at
    }
```

---

## 2. Migrations & Analytical Materialized View

- **`0001_initial_schema`:** Creates all 12 normalized tables, composite PKs (`order_items`, `payments`, `reviews`), foreign-key constraints, and B-tree indexes.
- **`0002_analytics_mview`:** Adds covering indexes (`ix_order_items_order_product`, `ix_products_cat_prod`) and materialized view `mv_order_fact_summary` (`99,441` order-grain rows with unique index on `order_id` and indexes on `(order_status, order_purchase_timestamp)`, `customer_state`, `customer_unique_id`). Note that `payment_total` preserves `NULL` for the single delivered order lacking payment rows so `AVG(payment_total)` remains exact (`R$ 159.86`).

## 3. Reconciled PostgreSQL Table Row Counts

| Table | Loaded Rows | Orphan FKs |
|---|---:|---:|
| `product_categories` | `73` | `0` |
| `geolocation` | `19,015` | `0` |
| `customers` | `99,441` | `0` |
| `sellers` | `3,095` | `0` |
| `products` | `32,951` | `0` |
| `orders` | `99,441` | `0` |
| `order_items` | `112,650` | `0` |
| `payments` | `103,886` | `0` |
| `reviews` | `99,224` | `0` |
| `data_import_history` | `1` (batch `completed`) | `0` |
| `model_metrics` | `3` (active models) | `0` |
