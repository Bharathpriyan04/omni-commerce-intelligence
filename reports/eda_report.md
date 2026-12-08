# Phase 5 Exploratory Data Analysis (EDA) Report

- **Generated (UTC):** 2026-12-07T16:42:50.945745+00:00
- **Data Source:** PostgreSQL (`omni_commerce_db`)

## Business Rules & Aggregation Safeguards

- **Completed Sales Definition:** Only orders with `order_status = 'delivered'` (`96,478` of `99,441` total orders) are included in recognized revenue. Canceled (`625`) and unavailable (`609`) orders are strictly excluded.
- **No Fan-Out Double Counting:** Order-level revenue sums `payments.payment_value` grouped by `order_id` prior to joining customer/order attributes. Product/category analyses sum `order_items.price` directly at the line-item grain.
- **CLV Definition:** Historical observed gross spend (sum of delivered order payments) per customer_unique_id; margin/COGS unavailable in Olist.

## 1. Sales Analysis

- **Total Completed Revenue (Payments):** R$ 15,422,461.77
- **Total Delivered Item GMV (`price`):** R$ 13,221,498.11 (+ R$ 2,198,275.64 freight across 110,197 items)
- **Average Order Value (AOV):** R$ 159.86

### Yearly Revenue Breakdown
| Year | Delivered Orders | Revenue (BRL) | Avg Order Value (BRL) |
|---|---:|---:|---:|
| 2016 | 267 | R$ 46,586.33 | R$ 175.14 |
| 2017 | 43,428 | R$ 6,922,900.24 | R$ 159.41 |
| 2018 | 52,783 | R$ 8,452,975.20 | R$ 160.15 |

### Top 10 Product Categories (Item Revenue)
| Category | Items Sold | Item Revenue (BRL) | Avg Price (BRL) |
|---|---:|---:|---:|
| `health_beauty` | 9,465 | R$ 1,233,131.72 | R$ 130.28 |
| `watches_gifts` | 5,859 | R$ 1,166,176.98 | R$ 199.04 |
| `bed_bath_table` | 10,953 | R$ 1,023,434.76 | R$ 93.44 |
| `sports_leisure` | 8,431 | R$ 954,852.55 | R$ 113.25 |
| `computers_accessories` | 7,644 | R$ 888,724.61 | R$ 116.26 |
| `furniture_decor` | 8,160 | R$ 711,927.69 | R$ 87.25 |
| `housewares` | 6,795 | R$ 615,628.69 | R$ 90.60 |
| `cool_stuff` | 3,718 | R$ 610,204.10 | R$ 164.12 |
| `auto` | 4,140 | R$ 578,966.65 | R$ 139.85 |
| `toys` | 4,030 | R$ 471,286.48 | R$ 116.94 |

### Payment Methods (Delivered Orders)
| Payment Type | Transactions | Orders | Total Value (BRL) | Avg Installments |
|---|---:|---:|---:|---:|
| `credit_card` | 74,586 | 74,304 | R$ 12,101,094.88 | 3.50 |
| `boleto` | 19,191 | 19,191 | R$ 2,769,932.58 | 1.00 |
| `voucher` | 5,493 | 3,679 | R$ 343,013.19 | 1.00 |
| `debit_card` | 1,486 | 1,485 | R$ 208,421.12 | 1.00 |

## 2. Customer Analysis

- **Total Unique Customers (All Orders):** 96,096
- **Delivered Unique Customers:** 93,358
- **One-Time vs Repeat Customers:** 90,557 one-time vs **2,801 repeat (3.0%)**
- **Average Purchase Frequency (Delivered):** 1.0334 orders/customer
- **Observed Historical CLV:** Mean R$ 165.20 | Median R$ 107.78 | 95th Percentile R$ 469.62

### Top 10 States by Revenue & Delivery Speed
| State | Orders | Unique Customers | Revenue (BRL) | Avg Delivery (Days) | Late Delivery % |
|---|---:|---:|---:|---:|---:|
| SP | 40,501 | 39,156 | R$ 5,770,266.19 | 8.76 | 5.89% |
| RJ | 12,350 | 11,917 | R$ 2,055,690.45 | 15.31 | 13.47% |
| MG | 11,354 | 11,001 | R$ 1,819,277.61 | 12.01 | 5.61% |
| RS | 5,345 | 5,168 | R$ 861,802.40 | 15.30 | 7.15% |
| PR | 4,923 | 4,769 | R$ 781,919.55 | 11.99 | 5.00% |
| SC | 3,546 | 3,449 | R$ 595,208.40 | 14.95 | 9.76% |
| BA | 3,256 | 3,158 | R$ 591,270.60 | 19.34 | 14.04% |
| DF | 2,080 | 2,019 | R$ 346,146.17 | 12.97 | 7.07% |
| GO | 1,957 | 1,895 | R$ 334,294.22 | 15.61 | 8.18% |
| ES | 1,995 | 1,928 | R$ 317,682.65 | 15.79 | 12.23% |

## 3. Delivery & Logistics Analysis

- **Evaluated Delivered Orders (with delivery timestamp):** 96,470
- **Average Actual Delivery Time:** 12.56 days (Median: 10.22 days)
- **Average Estimated Window:** 23.74 days (orders arrive on average 11.18 days ahead of estimate)
- **Late Deliveries:** 7,826 orders (**8.11%** delivered after estimated date)

## 4. Customer Review Analysis

- **Total Reviews:** 99,224 | **Overall Mean Score:** 4.086 / 5.0

### Delivery Timeliness vs Review Score
| Delivery Timeliness | Orders | Avg Review Score |
|---|---:|---:|
| 1. Early (>7d) | 70,929 | 4.32 |
| 2. On Time (0-7d early) | 17,234 | 4.20 |
| 3. Late 1-3d | 2,636 | 3.77 |
| 4. Late 4-7d | 1,773 | 2.32 |
| 5. Very Late (>7d) | 3,252 | 1.73 |

## 5. Key Business Insights

1. **Late deliveries severely penalize customer satisfaction:** Orders arriving early/on time average above 4.2 stars, whereas orders delayed >7 days drop sharply.
2. **Marketplace growth with low retention:** Olist scaled rapidly from 2017 into 2018, yet only ~3% of delivered customers placed more than one order—making retention & customer experience key growth levers.
3. **Geographic concentration:** São Paulo (`SP`) dominates order volume and enjoys the fastest delivery times, while northern/northeastern states experience significantly longer transit times and higher late-delivery rates.
4. **Credit card dominance:** Credit cards account for the majority of revenue and enable installment purchasing.
