# Phase 8 Performance Optimization Report

- **Generated (UTC):** 2026-12-07T17:40:00+00:00

---

## 1. Backend Optimizations Implemented

1. **PostgreSQL Materialized View & Covering Indexes ([0002_analytics_mview_and_indexes.py](file:///d:/DV%20Project/backend/alembic/versions/0002_analytics_mview_and_indexes.py)):**
   - Pre-joined order-grain summary `mv_order_fact_summary` (`99,441` rows) consolidating `orders`, `customers`, order-aggregated `payments`, and order-aggregated `reviews` with precomputed delivery lead-time columns.
   - Added indexes: `ix_mv_order_fact_order_id` (unique), `ix_mv_order_fact_status_ts`, `ix_mv_order_fact_state`, `ix_mv_order_fact_cust_uid`, `ix_order_items_order_product`, and `ix_products_cat_prod`.
   - Updated [db_loader.py](file:///d:/DV%20Project/backend/app/services/db_loader.py) to automatically refresh `mv_order_fact_summary` and clear `analytics_cache` after future data loads.
2. **Thread-Safe In-Memory TTL Cache ([cache.py](file:///d:/DV%20Project/backend/app/core/cache.py)):**
   - Added `TTLCache` (`ttl_seconds=120`, `max_entries=256`) in [analytics_service.py](file:///d:/DV%20Project/backend/app/services/analytics_service.py), bypassed automatically when non-`Session` test doubles are injected.

### Before vs After Service Latency Measurements (ms)

| Analytics Service | Before (Cold SQL) | After (Cold SQL w/ MV) | Cold Speedup | After (Warm Cache) |
|---|---:|---:|---:|---:|
| `dashboard_summary` | `5,545.12 ms` | `815.60 ms` | **6.8x** | `0.08 ms` |
| `sales_overview` | `17,194.12 ms` | `7,136.77 ms` | **2.4x** | `0.03 ms` |
| `customers_overview` | `7,008.24 ms` | `2,735.83 ms` | **2.6x** | `0.03 ms` |
| `products_overview` | `8,723.74 ms` | `7,276.49 ms` | **1.2x** | `0.02 ms` |
| `delivery_overview` | `4,099.73 ms` | `349.16 ms` | **11.7x** | `0.01 ms` |
| `reviews_overview` | `3,380.60 ms` | `1,490.67 ms` | **2.3x** | `0.01 ms` |

*(Backend `pytest` suite total runtime also improved from `90.37s` in Phase 6 to `56.07s` in Phase 8.)*

---

## 2. Frontend Optimizations Implemented

1. **Route-Level Code Splitting ([App.tsx](file:///d:/DV%20Project/frontend/src/App.tsx)):** Converted all 11 pages to `React.lazy()` + `Suspense` with skeleton fallbacks.
2. **Rollup Manual Chunk Splitting ([vite.config.ts](file:///d:/DV%20Project/frontend/vite.config.ts)):** Split `react-vendor`, `recharts-vendor`, and `icons-vendor`.
   - **Before:** Single monolithic JS bundle `794.56 kB` (`> 500 kB` Vite warning).
   - **After:** Entry chunk `index-*.js` reduced to **`85.90 kB`** (**9.2x smaller initial entry**; zero Vite chunk-size warnings).
3. **In-Flight Request Deduplication ([useApiQuery.ts](file:///d:/DV%20Project/frontend/src/hooks/useApiQuery.ts) & [FilterContext.tsx](file:///d:/DV%20Project/frontend/src/context/FilterContext.tsx)):** Shared `inflightRequests` cache eliminates duplicate `/api/dashboard/summary` calls on initial page boot.
