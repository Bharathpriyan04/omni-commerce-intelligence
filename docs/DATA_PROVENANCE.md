# Data Provenance (2026-12-09 verification build)

## Source of the CSVs used in this verification

The official source is the [Olist Brazilian E-Commerce Public Dataset on Kaggle](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) (CC BY-NC-SA 4.0). It could not be downloaded in this session because the Kaggle API host was blocked by the workspace network policy. The nine files were instead taken from two public GitHub copies of the dataset:

| Files | Copy | Commit |
|---|---|---|
| customers, order_items, order_payments, order_reviews, orders, products, sellers, category translation | `spdrio/Brazilian-E-Commerce-Public-Dataset-by-Olist` (`files/`) | `fa0cc6d1aff713d3c8b9a1e633b56889881848bf` |
| geolocation | `dujiaying/olist` (`data/`) | `96d0db2e45e684d5a7069911368d823a19e82d38` |

These are community copies, not the official download, so they are treated as provisional.

## Verification against known official figures

| Check | Expected | Found |
|---|---|---|
| customers / orders / order_items / payments / products / sellers / translation / geolocation row counts | 99,441 / 99,441 / 112,650 / 103,886 / 32,951 / 3,095 / 71 / 1,000,163 | identical |
| orders by status (delivered / canceled / unavailable) | 96,478 / 625 / 609 | identical |
| Completed (delivered) payment revenue | R$ 15,422,461.77 | R$ 15,422,461.77 |
| order_reviews rows | 99,224 (as recorded in `reports/row_counts_report.csv`) | **100,000** (99,173 unique review_id) |

The reviews file differs from the one used for the original project, which is probably an older release. Everything that depends on reviews (average review score, review distribution, delivery-delay vs review analysis, review counts) is provisional until the official `olist_order_reviews_dataset.csv` is loaded. Two existing tests (`test_delivery_and_reviews_overview`, `test_processed_csvs_reconcile_and_preserve_fk_integrity`) expect 99,224 reviews and fail on this copy; they were left unchanged on purpose.

## SHA-256 of the files loaded

```
983a422239e1712ded753b3bf9ecf47dc73f144d306029dcfa99e70a226883d2  olist_customers_dataset.csv
b514f6fc991b9566aeba02aa5d67e2c3630f034b60a0e05aa0d082a3b66d88d6  olist_geolocation_dataset.csv
0bc4d068c4fe38cbb01bd90e8746e3c613fe7b4baef75fab7b0e329701c3e279  olist_order_items_dataset.csv
4f713964f2815dbbaa40b9488268c55aac3627bfce5aa96cf58d1f3616de3cc0  olist_order_payments_dataset.csv
0dff69f6fed33a13648020198ea94d7ae12afbdd4904186c6cd904e27a3e1ccd  olist_order_reviews_dataset.csv
8df58ef3d2d7e9944010f7beecd9b75367f5588ec6e3c91cec19ae3345ef9ecf  olist_orders_dataset.csv
3e6569628a17fbc75fd206ee357b59e20364b9afa90f5b6cd5b4d624c58aa9cc  olist_products_dataset.csv
1f643d2b950373b85735e7794b20986f528d7a000432e7c6f9bcbb44d0846a0e  olist_sellers_dataset.csv
9da093e114e517534d7a6903b253b0d24a582830b99ea9e8ef48a90b79d60967  product_category_name_translation.csv
```

## Local verification results (PostgreSQL 16, throwaway local database)

- Alembic `0001` and `0002` applied cleanly. Cleaning ran with raw files unchanged. The loader reported all counts matching and 0 orphans.
- KPI reconciliation of `/api/dashboard/summary` against independent pandas calculations on the raw CSVs: revenue R$ 15,422,461.77, delivered orders 96,478, delivered unique customers 93,358 and per-order average review score 4.1427 (API shows 4.143) all agree.
- Backend tests: 27 passed, 2 failed (the review-count expectation above).
- This was a local database only. No production database has been loaded or verified.

## Added 2026-12-13: Olist Marketing Funnel dataset (open data)

| File | Rows | SHA-256 (first 16) | Source |
|---|---|---|---|
| `olist_marketing_qualified_leads_dataset.csv` | 8,000 | `5537753b7549ce40` | GitHub `mara/mara-olist-ecommerce-data` @ `663660edff1b4cd711a172027081915771628b9f`, path `data/olist-marketing-funnel/` |
| `olist_closed_deals_dataset.csv` | 842 | `1433f402d8fff00c` | same |

- Original dataset: "Marketing Funnel by Olist" (Kaggle, `olistbr/marketing-funnel-olist`), licence **CC BY-NC-SA 4.0** (non-commercial, share-alike, attribution to Olist). The `mara` repository is MIT-licensed code that redistributes the CSVs; the data licence is Olist's.
- Row counts match the published dataset (8,000 MQLs / 842 closed deals). Integrity checked: `mql_id` unique, every closed deal has a lead, `seller_id` unique.
- Kaggle, IBGE and World Bank hosts were not reachable from the build environment, so no other external datasets were added.
- Known data limits (surfaced in the UI, not hidden): 60 leads have no origin; only 380 of 842 closed-deal sellers exist in the marketplace `sellers` table; 797 deals declare a monthly revenue of 0 or blank (treated as "not declared"); 1 deal has a won date before first contact (excluded from time-to-close).
- Reviews: the `mara` copy of `olist_order_reviews_dataset.csv` is byte-identical (same SHA-256) to the file already used (100,000 rows), so it does not resolve the 99,224-row discrepancy noted above.

## Deployment bundles (added 2026-12-13)

`datasets/bundle/` holds the cleaned Olist CSVs and the two funnel CSVs as `.tar.gz` so a fresh deployment can load itself (`backend/scripts/bootstrap_data.py`, which refuses to load if a SHA-256 differs).

| Bundle | SHA-256 |
|---|---|
| `olist_processed.tar.gz` (9 cleaned tables) | `3c056ae9f34a5f699561073660ae162946dec73c9b4c285a2ecdf96d001f17a2` |
| `olist_marketing_funnel.tar.gz` | `c6fcb999512eaaf6d187c7132e6491dba37d0ff1151e25be55508d167b8acd41` |

Redistributed under the original CC BY-NC-SA 4.0 licence: attribution to Olist, non-commercial use, share-alike.
