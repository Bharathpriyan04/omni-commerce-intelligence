# Supabase setup (database)

The Supabase project `xojnkisfzrjjbsjxeoei` (ap-northeast-2) has the full schema applied (migration
`omni_commerce_schema_0003`, equal to Alembic head `0003_marketing_funnel`), including the
`mv_order_fact_summary` materialized view. **No rows are loaded yet** - loading data must happen from a
machine that can reach the database (the row data is far too large to push through an AI connector).

Row Level Security is enabled on every table with no policies, and the materialized view is revoked from
the `anon` and `authenticated` roles. Supabase's public REST API therefore cannot read or write any of this
data; only the backend, connecting with the database role, can. The Supabase advisor reports this as 15 INFO
items ("RLS enabled, no policy"), which is the intended state.

## Load the data (run once, on your own machine)

1. Supabase dashboard -> **Connect** -> copy the **Session pooler** connection string (works over IPv4).
   Append `?sslmode=require` if it is not already there. Treat it as a secret: never commit it or paste it in chat.
2. In PowerShell, from the repo root:

```powershell
cd backend
$env:DATABASE_URL = "<your Supabase connection string>"
pip install -r requirements.txt

python -m alembic upgrade head                    # no-op: already at 0003
python -m app.services.data_processing            # clean raw CSVs (datasets/raw) -> datasets/processed
python -m app.services.db_loader                  # load core tables, verify counts, refresh the view
python scripts/load_marketing_funnel.py           # marketing funnel tables (needs the two funnel CSVs in datasets/raw)
python -m app.utils.register_existing_models      # register the trained models
```

3. Verify: start the API with the same `DATABASE_URL` and open `/api/audit/kpis`. Every KPI should report
   `pass` (expected delivered revenue R$ 15,422,461.77 on the Olist data used here).

Raw CSVs are not committed; see `DATA_PROVENANCE.md` for sources and checksums. The funnel CSVs come from the
Olist Marketing Funnel dataset (CC BY-NC-SA 4.0).

## Point the deployed API at it

Set `DATABASE_URL` as a secret environment variable on the API host (Render: `sync: false` in `render.yaml`).
