# Machine Learning Documentation

Source code: [segmentation.py](file:///d:/DV%20Project/backend/app/services/segmentation.py), [forecasting.py](file:///d:/DV%20Project/backend/app/services/forecasting.py), [churn.py](file:///d:/DV%20Project/backend/app/services/churn.py)

---

## 1. Customer Segmentation (`customer_segmentation.joblib`)
- **Dataset:** `93,358` unique delivered customers grouped at `customer_unique_id`.
- **Features:** `recency_days` (relative to `2018-08-30T15:00:37+00:00`), `frequency`, `monetary`.
- **Preprocessing:** 99.5th percentile outlier clipping (for fitting), `log1p(frequency)` and `log1p(monetary)`, followed by `StandardScaler`.
- **Cluster Selection (`k=3..6`):**
  - `k=3`: Silhouette `0.3610`, Davies-Bouldin `0.8960`
  - **`k=4` (Selected):** Silhouette **`0.3733`**, Davies-Bouldin **`0.7660`**, Calinski-Harabasz `78,706.09`
  - `k=5`: Silhouette `0.3579`, Davies-Bouldin `0.8211`
  - `k=6`: Silhouette `0.3475`, Davies-Bouldin `0.8491`
- **Discovered Business Segments:**
  1. **High-Value Recent Buyers:** `27,706` (`29.68%` customers) — `R$ 8,870,553.04` (`57.52%` revenue), avg `R$ 320.17`, recency `175.7d`.
  2. **At-Risk / Dormant Low-Spend:** `27,180` (`29.11%`) — `R$ 3,208,138.12` (`20.80%`), avg `R$ 118.03`, recency `424.7d`.
  3. **Recent Standard Buyers:** `35,671` (`38.21%`) — `R$ 2,479,413.40` (`16.08%`), avg `R$ 69.51`, recency `146.7d`.
  4. **Loyal Repeat Buyers:** `2,801` (`3.00%`, **100%** repeat rate, avg `2.11` orders) — `R$ 864,357.21` (`5.60%`), avg `R$ 308.59`.

---

## 2. Daily Sales Forecasting (`sales_forecasting.joblib`)
- **Dataset:** Continuous daily completed revenue (`2017-01-05` to `2018-08-19`, `592` days; `0` zero-revenue days).
- **Leakage-Free Features:** Calendar (`day_of_week`, `is_weekend`, `day_of_month`, `month`, `sin_doy`, `cos_doy`) and strictly past `shift(1)` lags/rolling stats (`lag_1`, `lag_7`, `lag_14`, `lag_28`, `rolling_mean_7`, `rolling_std_7`, `rolling_mean_28`).
- **Chronological Splits:** Train `2017-02-02`..`2018-03-02` (`394` days) | Val `2018-03-03`..`2018-05-26` (`85` days) | Test `2018-05-27`..`2018-08-19` (`85` days).
- **Test Evaluation Results:**
  - Seasonal Naive (`lag_7`): MAE `R$ 7,647.23`, RMSE `R$ 9,706.97`, MAPE `23.30%`
  - **`Random Forest Regressor` (Selected):** MAE **`R$ 5,851.37`**, RMSE **`R$ 7,425.65`**, MAPE **`18.03%`**
  - Gradient Boosting Regressor: MAE `R$ 8,161.09`, RMSE `R$ 10,639.02`, MAPE `24.47%`

---

## 3. Customer Inactivity Risk Prediction (`customer_inactivity.joblib`)
- **Important Disclaimer:** Predicts an **experimental historical purchasing inactivity proxy**, NOT verified customer churn.
- **Leakage-Free Windows:** Observation cutoff `2018-02-28T23:59:59Z`; excluded customers with first purchase after `2018-01-29T23:59:59Z` (`< 30d` history). Future target window: `2018-03-01`..`2018-08-29` (~182 days).
- **Eligible Cohort:** `48,754` customers (`48,214` inactive [`98.89%`] vs `540` returning [`1.11%`]); Train `36,565` / Test `12,189` (75/25 stratified).
- **Test Evaluation Results:**
  - Majority Baseline (`DummyClassifier`): ROC-AUC `0.5000`, Balanced Acc `0.5000`, Returning Recall `0.000`
  - **`Logistic Regression (Balanced)` (Selected):** ROC-AUC **`0.6107`**, Balanced Acc **`0.5813`**, Returning Recall **`0.585`** (`79/135` caught), Inactive F1 `0.730`
  - Random Forest (Balanced Subsample): ROC-AUC `0.5942`, Balanced Acc `0.5218`, Returning Recall `0.141`
