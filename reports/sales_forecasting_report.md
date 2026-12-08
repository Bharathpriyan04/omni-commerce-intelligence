# Sales Forecasting Report (Chronological Daily Revenue)

- **Trained At (UTC):** 2026-12-07T16:44:18.963826+00:00
- **Selected Model (by Validation RMSE):** `Random Forest Regressor`
- **Saved Artifact:** `trained_models\sales_forecasting.joblib`

## 1. Time Series Scope & Chronological Splits

- **Continuous Daily Series:** `2017-01-05` to `2018-08-19` (592 days, zero-filled for missing dates; 2016 sparse pilot period and incomplete late-August 2018 tail excluded).
- **Training Split:** `2017-02-02 to 2018-03-02 (394 days)`
- **Validation Split:** `2018-03-03 to 2018-05-26 (85 days)`
- **Test Split (Holdout):** `2018-05-27 to 2018-08-19 (85 days)`
- **Leakage Prevention:** All lag (`lag_1`, `lag_7`, `lag_14`, `lag_28`) and rolling statistics (`rolling_mean_7`, `rolling_std_7`, `rolling_mean_28`) use `shift(1)` prior to rolling windows.

## 2. Model Evaluation Results

| Model | Val MAE (BRL) | Val RMSE (BRL) | Val MAPE (%) | Test MAE (BRL) | Test RMSE (BRL) | Test MAPE (%) |
|---|---:|---:|---:|---:|---:|---:|
| Seasonal Naive (lag_7) | R$ 7,957.17 | R$ 10,618.26 | 24.06% | R$ 7,647.23 | R$ 9,706.97 | 23.3% |
| Random Forest Regressor | R$ 6,808.60 | R$ 9,098.65 | 19.48% | R$ 5,851.37 | R$ 7,425.65 | 18.03% |
| Gradient Boosting Regressor | R$ 8,112.92 | R$ 10,546.43 | 24.0% | R$ 8,161.09 | R$ 10,639.02 | 24.47% |

Best Test Performance (`Random Forest Regressor`): **MAE = R$ 5,851.37**, **RMSE = R$ 7,425.65**, **MAPE = 18.03%**.

## 3. Future 30-Day Forecast (Clearly Labeled Forecast — Not Actual Revenue)

| Forecast Date | Predicted Revenue (BRL) | 95% Lower (BRL) | 95% Upper (BRL) |
|---|---:|---:|---:|
| 2018-08-20 | R$ 43,200.21 | R$ 28,572.12 | R$ 57,828.31 |
| 2018-08-21 | R$ 42,892.34 | R$ 27,903.00 | R$ 57,881.67 |
| 2018-08-22 | R$ 42,692.92 | R$ 27,350.84 | R$ 58,034.99 |
| 2018-08-23 | R$ 42,388.24 | R$ 26,701.36 | R$ 58,075.12 |
| 2018-08-24 | R$ 37,387.05 | R$ 21,362.77 | R$ 53,411.32 |
| 2018-08-25 | R$ 26,968.46 | R$ 10,613.76 | R$ 43,323.17 |
| 2018-08-26 | R$ 27,841.67 | R$ 11,163.07 | R$ 44,520.26 |
| 2018-08-27 | R$ 43,713.77 | R$ 26,717.46 | R$ 60,710.08 |
| 2018-08-28 | R$ 43,983.53 | R$ 26,675.33 | R$ 61,291.72 |
| 2018-08-29 | R$ 43,279.27 | R$ 25,664.72 | R$ 60,893.83 |

## 4. Model Limitations

- Multi-step recursive forecasts depend on previously predicted values, causing uncertainty bands to widen with horizon.
- External promotions (e.g., Black Friday) and marketplace seller onboarding shifts are not modeled via exogenous variables.
