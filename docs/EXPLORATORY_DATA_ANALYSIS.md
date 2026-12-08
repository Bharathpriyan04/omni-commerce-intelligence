# Exploratory Data Analysis (EDA) Summary

Source code: [eda.py](file:///d:/DV%20Project/backend/app/services/eda.py) | Full report: [eda_report.md](file:///d:/DV%20Project/reports/eda_report.md)

## 1. Analytical Safeguards
- Completed revenue includes only `order_status = 'delivered'` (`96,478` of `99,441` orders). Canceled (`625`) and unavailable (`609`) orders are excluded.
- Order-level revenue sums `payments.payment_value` per `order_id` prior to customer/order joins to prevent line-item fan-out duplication.

## 2. Key Observed Metrics

### Sales & Payment Analysis
- **Total Completed Revenue (Payments):** `R$ 15,422,461.77` (`96,477` delivered orders with payment rows)
- **Average Order Value (AOV):** `R$ 159.86`
- **Delivered Item GMV:** `R$ 13,221,498.11` (+ `R$ 2,198,275.64` freight across `110,197` items)
- **Yearly Revenue:** `2016`: `R$ 46,586.33` (`267` orders) | `2017`: `R$ 6,922,900.24` (`43,428` orders) | `2018`: `R$ 8,452,975.20` (`52,783` orders)
- **Top Categories:** `health_beauty` (`R$ 1,233,131.72`), `watches_gifts` (`R$ 1,166,176.98`), `bed_bath_table` (`R$ 1,023,434.76`), `sports_leisure` (`R$ 954,852.55`).
- **Top Payment Method:** `credit_card` (`R$ 12,101,094.88` across `74,304` orders, mean `3.50` installments), followed by `boleto` (`R$ 2,769,932.58`).

### Customer Analysis
- **Total Unique Customers (All Orders):** `96,096` | **Delivered Unique Customers:** `93,358`
- **Repeat Rate:** `2,801` repeat customers (**3.00%**) vs `90,557` one-time customers (`1.0334` avg orders/customer).
- **Observed Historical CLV (Gross Spend):** Mean `R$ 165.20`, Median `R$ 107.78`, 95th percentile `R$ 469.62`.

### Delivery & Review Analysis
- **Delivery Duration (`96,470` orders w/ timestamp):** Mean `12.56` days (median `10.22` days) vs `23.74` days estimated.
- **Late Delivery Rate:** `8.11%` (`7,826` orders).
- **Geographic Contrast:** `SP` averages `8.76` days (`5.89%` late), while `BA` averages `19.34` days (`14.04%` late) and `RJ` `15.31` days (`13.47%` late).
- **Review Score (`99,224` total reviews):** Mean `4.086 / 5.0` (`4.156` across delivered orders). Rating drops sharply with delay: `4.32` (Early `>7d`) → `4.20` (On Time) → `3.77` (Late 1–3d) → `2.32` (Late 4–7d) → `1.73` (Very Late `>7d`).
