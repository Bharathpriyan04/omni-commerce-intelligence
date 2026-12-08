# Project Overview — OMNI-COMMERCE INTELLIGENCE

- **Project Title:** OMNI-COMMERCE INTELLIGENCE
- **Subtitle:** An AI-Powered E-Commerce Business Analytics, Customer Behaviour and Sales Intelligence Platform
- **Dataset:** Olist Brazilian E-Commerce Public Dataset (Kaggle, `olistbr/brazilian-ecommerce`)

## Executive Summary
OMNI-COMMERCE INTELLIGENCE is a full-stack business intelligence and machine learning platform built to transform `1,550,922` raw transactional e-commerce records into verified PostgreSQL analytics, interactive visualizations, and reproducible predictive insights.

## Core Capabilities
1. **End-to-End Data Engineering:** Automated CSV/ZIP validation, context-aware null handling, coordinate outlier filtering, category translation resolution, and idempotent transactional loading into PostgreSQL.
2. **SQL-Backed BI & Optimization:** Normalized 12-table relational schema + indexed materialized view (`mv_order_fact_summary`) + TTL response cache serving fan-out-safe aggregations.
3. **Applied Machine Learning:**
   - **Customer Segmentation:** RFM + K-Means (`k=4`, Silhouette `0.3733`) across `93,358` customers.
   - **Sales Forecasting:** Chronological daily revenue forecasting (`Random Forest Regressor`, Test MAE `R$ 5,851.37`, RMSE `R$ 7,425.65`, MAPE `18.03%`).
   - **Customer Inactivity Risk:** Leakage-free historical inactivity proxy (`Logistic Regression Balanced`, ROC-AUC `0.6107`, Balanced Accuracy `0.5813`).
4. **Enterprise SaaS Frontend:** 11-page React + TypeScript + Tailwind + Recharts web application with global filters, pagination, and responsive mobile support.
