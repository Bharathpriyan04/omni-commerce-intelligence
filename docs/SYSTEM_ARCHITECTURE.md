# System Architecture & Data Flow Diagrams

## 1. Overall System Architecture

```mermaid
flowchart TB
    subgraph DataLayer["Data & Persistence Layer"]
        Raw["Raw Olist CSVs (9 files, 1,550,922 rows)"]
        Clean["Cleaning Pipeline (data_processing.py)"]
        Proc["Processed CSVs (9 files, 569,776 rows)"]
        Loader["Idempotent Staging Loader (db_loader.py)"]
        PG[("PostgreSQL 19: omni_commerce_db\n12 Tables + mv_order_fact_summary")]
        Raw --> Clean --> Proc --> Loader --> PG
    end

    subgraph MLLayer["Data Science & ML Layer"]
        EDA["EDA Service (eda.py)"]
        Seg["RFM K-Means (segmentation.py)"]
        Fcst["Daily Forecasting (forecasting.py)"]
        Inact["Inactivity Risk (churn.py)"]
        Joblib["Saved Artifacts (trained_models/*.joblib)"]
        PG --> EDA
        PG --> Seg --> Joblib
        PG --> Fcst --> Joblib
        PG --> Inact --> Joblib
    end

    subgraph AppLayer["Backend & Frontend Application"]
        API["FastAPI Application (app/main.py)\nSQLAlchemy + TTLCache + MLModelManager"]
        UI["React 18 + TypeScript + Recharts SPA\n11 Pages + Axios + FilterContext"]
        PG --> API
        Joblib --> API
        API <-->|"REST JSON (/api/*)"| UI
    end
```

---

## 2. Data Preprocessing Pipeline

```mermaid
flowchart LR
    A["Raw CSVs / ZIP Archive\n(datasets/raw)"] --> B["Schema, Encoding & Delimiter Validation\n(dataset_validator.py)"]
    B --> C["Category Gap Resolution\n(+2 unmapped categories)"]
    B --> D["Geolocation Dedup & Brazil BBox Filter\n(1,000,163 -> 19,015 median centroids)"]
    B --> E["Null Preservation & Timestamp Parsing\n(No artificial 0 imputation)"]
    B --> F["Composite Key Validation\n(reviews: review_id + order_id)"]
    C & D & E & F --> G["Processed CSVs (datasets/processed)\n+ Quality Reports (reports/)"]
    G --> H["COPY to TEMP Staging + ON CONFLICT DO NOTHING\n+ REFRESH MATERIALIZED VIEW"]
```

---

## 3. Machine Learning Workflow

```mermaid
flowchart TD
    DB[("PostgreSQL: omni_commerce_db")] --> RFM["RFM Extraction (93,358 customers)\nClip 99.5% + log1p + StandardScaler"]
    RFM --> KM["K-Means Sweep (k=3..6)\nBest k=4 (Silhouette=0.3733)"]

    DB --> TS["Daily Delivered Payments (592 days)\nShift(1) Causal Lags + Calendar"]
    TS --> Split["Chronological 70/15/15 Split\nTrain(394) / Val(85) / Test(85)"]
    Split --> CompTS["Compare Naive vs RF vs GB\nBest: Random Forest (RMSE R$ 7,425.65)"]

    DB --> Win["Leakage-Free Cutoff (2018-02-28)\n>=30d History (48,754 customers)"]
    Win --> Clf["Stratified 75/25 Split\nDummy vs LogReg vs RF"]
    Clf --> BestClf["Best: Logistic Regression Balanced\n(ROC-AUC=0.6107, Proxy Only)"]

    KM & CompTS & BestClf --> Save["Save .joblib + Record model_metrics"]
```

---

## 4. Frontend-to-Backend Request Flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant R as React Page + useApiQuery
    participant C as Axios Client + Proxy
    participant F as FastAPI Router
    participant M as TTLCache / MLModelManager
    participant P as PostgreSQL (mv_order_fact_summary)

    U->>R: Open / or apply Global Filter
    R->>C: cachedFetch(key) deduplicates in-flight call
    C->>F: GET /api/dashboard/summary?state=SP
    F->>M: Check TTLCache (120s)
    alt Cache Hit
        M-->>F: Return cached DashboardSummaryResponse (<1ms)
    else Cache Miss
        M->>P: Parameterized SQL on mv_order_fact_summary
        P-->>M: Aggregated metrics
        M-->>F: Store in cache & return JSON
    end
    F-->>C: 200 OK JSON
    C-->>R: Update KPI Cards & Recharts Visualizations
```
