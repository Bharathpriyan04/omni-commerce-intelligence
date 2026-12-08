# Central Machine Learning Model Comparison Report

- **Generated (UTC):** 2026-12-07T16:45:58.664114+00:00
- **Active Models Registered in PostgreSQL (`model_metrics`):** 3

## 1. Summary Comparison Across All Three ML Tasks

| Task | Best Model | Dataset Used | Train / Test Period | Key Metrics | Saved Artifact |
|---|---|---|---|---|---|
| Customer Segmentation | `KMeans (k=4)` | Delivered customer RFM from omni_commerce_db (93,358 unique customers) | Full observed delivered history up to 2018-08-30T15:00:37+00:00 | `k=4, inertia=79358.29, silhouette_score=0.3733, calinski_harabasz_score=78706.09, davies_bouldin_score=0.766` | `trained_models\customer_segmentation.joblib` |
| Sales Forecasting | `Random Forest Regressor` | Daily completed-order payment revenue (592 days) | Train: 2017-02-02 to 2018-03-02 (394 days) | Val: 2018-03-03 to 2018-05-26 (85 days) | Test: 2018-05-27 to 2018-08-19 (85 days) | `mae=5851.37, rmse=7425.65, mape_pct=18.03` | `trained_models\sales_forecasting.joblib` |
| Customer Inactivity Risk Prediction | `Logistic Regression (Balanced)` | Eligible historical customers (48,754 customers with >=30d pre-cutoff history) | Features <= 2018-02-28T23:59:59Z | Target Window: 2018-03-01 to 2018-08-29 (~182 days) | Train=36,565, Test=12,189 (75/25 stratified) | `roc_auc=0.6107, balanced_accuracy=0.5813, macro_f1=0.3798, f1_inactive_1=0.7299, recall_returning_0=0.5852` | `trained_models\customer_inactivity.joblib` |

## 2. Model Limitations & Operational Guidance

### Customer Segmentation (`KMeans (k=4)`)
- ~97% of Olist customers have frequency=1, concentrating repeat-buyer variance into a small 3% cluster.
- Static snapshot segments do not incorporate marketing channel or post-purchase return data.

### Sales Forecasting (`Random Forest Regressor`)
- Recursive multi-step forecasts accumulate variance as horizon increases.
- No exogenous promotion/campaign regressors (e.g., Black Friday spikes) are included.

### Customer Inactivity Risk Prediction (`Logistic Regression (Balanced)`)
- Models historical purchasing inactivity proxy, NOT verified subscription churn.
- Severe class imbalance (~98.89% single-period inactivity) constrains minority-class precision.

## 3. PostgreSQL `model_metrics` Registry Verification

| ID | Model Name | Model Type | Version | Status | Artifact Path | Active |
|---:|---|---|---|---|---|---|
| 1 | `customer_segmentation_rfm_kmeans` | `KMeans (k=4)` | `1.0.0` | `trained` | `trained_models\customer_segmentation.joblib` | `True` |
| 2 | `sales_forecasting_daily_revenue` | `Random Forest Regressor` | `1.0.0` | `trained` | `trained_models\sales_forecasting.joblib` | `True` |
| 3 | `customer_inactivity_risk_classifier` | `Logistic Regression (Balanced)` | `1.0.0` | `trained` | `trained_models\customer_inactivity.joblib` | `True` |
