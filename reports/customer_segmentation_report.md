# Customer Segmentation Report (RFM + K-Means)

- **Trained At (UTC):** 2026-12-07T16:43:37.108194+00:00
- **Reference Date (Max Delivered Purchase + 1 Day):** 2018-08-30T15:00:37+00:00
- **Unique Delivered Customers Clustered:** 93,358
- **Selected Model:** `KMeans (k=4)`
- **Saved Artifact:** `trained_models\customer_segmentation.joblib`

## 1. Feature Engineering & Preprocessing

- **Recency (`recency_days`):** Days elapsed from each customer's most recent delivered purchase timestamp to the dataset reference date.
- **Frequency (`frequency`):** Distinct delivered `order_id` count per `customer_unique_id`.
- **Monetary (`monetary`):** Sum of order-level `payment_value` (BRL) across delivered orders per `customer_unique_id`.
- **Outlier & Skew Handling:** Values are clipped at the 99.5th percentile for model fitting, `frequency` and `monetary` are `log1p`-transformed, and all 3 features are standardized with `StandardScaler`.

## 2. Cluster Count Evaluation (k = 3..6)

| k | Inertia | Silhouette Score (15k sample) | Calinski-Harabasz | Davies-Bouldin |
|---:|---:|---:|---:|---:|
| 3 | 120,004.25 | 0.3610 | 62,262.44 | 0.8960 |
| 4 | 79,358.29 | 0.3733 | 78,706.09 | 0.7660 |
| 5 | 63,899.16 | 0.3579 | 78,956.09 | 0.8211 |
| 6 | 52,802.04 | 0.3475 | 80,362.64 | 0.8491 |

Selected **k = 4** (Silhouette = `0.3733`, Davies-Bouldin = `0.766`).

## 3. Segment Business Profiles

| Segment Label | Customers | Customer Share | Avg Recency (d) | Avg Frequency | Repeat % | Avg Monetary (BRL) | Total Revenue (BRL) | Revenue Share |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| High-Value Recent Buyers | 27,706 | 29.68% | 175.7 | 1.00 | 0.0% | R$ 320.17 | R$ 8,870,553.04 | 57.52% |
| At-Risk / Dormant Low-Spend | 27,180 | 29.11% | 424.7 | 1.00 | 0.0% | R$ 118.03 | R$ 3,208,138.12 | 20.8% |
| Recent Standard Buyers | 35,671 | 38.21% | 146.7 | 1.00 | 0.0% | R$ 69.51 | R$ 2,479,413.40 | 16.08% |
| Loyal Repeat Buyers | 2,801 | 3.0% | 220.8 | 2.11 | 100.0% | R$ 308.59 | R$ 864,357.21 | 5.6% |

## 4. Model Limitations

- ~97% of Olist customers placed only 1 delivered order, so repeat-purchase variance is concentrated in a small ~3% segment.
- Segments reflect historical purchasing within the 2016–2018 snapshot and do not account for external marketing campaigns or returns.
