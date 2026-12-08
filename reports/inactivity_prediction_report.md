# Customer Inactivity Risk Prediction Report

> **Important Scope Note:** The Olist dataset has no verified subscription cancellation or churn labels. This model predicts a **historical purchasing inactivity proxy** (whether a customer with prior history placed zero delivered orders in a subsequent 6-month window), NOT confirmed customer churn.

- **Trained At (UTC):** 2026-12-07T16:45:21.089405+00:00
- **Selected Model (by Test ROC-AUC):** `Logistic Regression (Balanced)`
- **Saved Artifact:** `trained_models\customer_inactivity.joblib`

## 1. Leakage-Free Window & Target Construction

- **Observation Cutoff (`T_cutoff`):** `2018-02-28T23:59:59Z` (all features computed strictly from orders on or before this timestamp).
- **Minimum History Exclusion:** Excluded customers whose first delivered order occurred after `2018-01-29T23:59:59Z` (< 30 days observation history).
- **Future Prediction Window:** `2018-03-01 to 2018-08-29 (~182 days)`.
- **Eligible Cohort:** `48,754` customers (`48,214` inactive [`98.89%`] vs `540` returning [`1.11%`]).
- **Train / Test Split:** `36,565` train / `12,189` test (75/25 stratified).

## 2. Model Comparison (Held-Out Test Set)

| Model | ROC-AUC | Balanced Acc | Macro F1 | Inactive (1) Prec / Rec / F1 | Returning (0) Prec / Rec / F1 |
|---|---:|---:|---:|---|---|
| Majority Baseline (DummyClassifier) | 0.5000 | 0.5000 | 0.4972 | 0.989 / 1.000 / 0.994 | 0.000 / 0.000 / 0.000 |
| Logistic Regression (Balanced) | 0.6107 | 0.5813 | 0.3798 | 0.992 / 0.577 / 0.730 | 0.015 / 0.585 / 0.030 |
| Random Forest (Balanced Subsample) | 0.5942 | 0.5218 | 0.4864 | 0.990 / 0.903 / 0.944 | 0.016 / 0.141 / 0.029 |

### Best Model Confusion Matrix (`Logistic Regression (Balanced)`)

| Actual \ Predicted | Pred: Returned (0) | Pred: Inactive (1) |
|---|---:|---:|
| Actual: Returned (0) | 79 | 56 |
| Actual: Inactive (1) | 5,095 | 6,959 |

## 3. Top Feature Drivers

| Feature | Importance / |Weight| |
|---|---:|
| `cat__customer_state_MS` | 3.2999 |
| `cat__customer_state_PB` | 2.9498 |
| `cat__customer_state_PI` | 2.9279 |
| `cat__customer_state_TO` | 1.7524 |
| `cat__customer_state_AM` | 1.3012 |
| `cat__customer_state_AC` | 1.2147 |
| `cat__customer_state_GO` | 1.1497 |
| `cat__customer_state_RS` | 1.0282 |
| `num__recency_at_cutoff_days` | 1.0036 |
| `num__past_avg_order_value` | 0.9849 |

## 4. Model Limitations

- Severe natural class imbalance (~98.9% single-period inactivity) limits returning-class precision even with balanced class weights.
- Predictions reflect historical repeat-purchase propensity within Olist's 2017–2018 catalog and should not be interpreted as guaranteed customer departure.
