# Docker Setup Guide — OMNI-COMMERCE INTELLIGENCE

## 1. Prerequisites
- **Docker Engine** (`24+`) and **Docker Compose v2** (`docker compose version`)
- Copy `.env.example` to `.env` and set a strong `POSTGRES_PASSWORD` and `APP_SECRET_KEY`.
- Ensure the three pre-trained models exist in `trained_models/`:
  - `trained_models/customer_segmentation.joblib`
  - `trained_models/sales_forecasting.joblib`
  - `trained_models/customer_inactivity.joblib`

---

## 2. Container Architecture

| Service | Container Name | Base Image | Internal Host:Port | Host Port Mapping |
|---|---|---|---|---|
| `postgres` | `omni_commerce_postgres` | `postgres:16-alpine` | `postgres:5432` | *Internal network only (not exposed publicly)* |
| `backend` | `omni_commerce_backend` | `python:3.12-slim` | `backend:8000` | `127.0.0.1:8000 -> 8000` |
| `frontend` | `omni_commerce_frontend` | `nginx:1.27-alpine` | `frontend:80` | `3000 -> 80` |

- **Networking:** All three containers share the `omni_network` bridge network. Nginx proxies `/api/*`, `/docs`, and `/openapi.json` to `http://backend:8000`, and `backend` connects to `postgres:5432` using Docker service DNS.
- **Database Safety:** `backend/docker-entrypoint.sh` waits for `postgres` healthcheck, then executes `alembic upgrade head` idempotently without dropping or deleting existing rows.
- **Persistence:** PostgreSQL data is stored in named Docker volume `omni_commerce_postgres_data`.

---

## 3. Essential Docker Commands

### Build all services
```bash
docker compose build
```

### Start the full stack in detached mode
```bash
docker compose up -d
```

### View live logs
```bash
docker compose logs -f
# Or for a single service:
docker compose logs -f backend
```

### Run database migrations manually (also runs automatically on backend start)
```bash
docker compose exec backend alembic upgrade head
```

### Restart services
```bash
docker compose restart
```

### Stop services (preserves PostgreSQL data volume)
```bash
docker compose stop
```

### Remove containers without deleting persistent PostgreSQL data
```bash
docker compose down
```
*(Never pass `-v` unless you intentionally want to wipe `omni_commerce_postgres_data`.)*

---

## 4. Loading Olist Data into a Fresh Docker PostgreSQL Volume

The original raw CSVs (`datasets/raw/`) are excluded from Docker build contexts via `.dockerignore`. On a fresh database:

1. If `datasets/processed/` is not yet generated locally, run the Phase 3 cleaning pipeline (or mount `./datasets/raw:/app/datasets/raw:ro` temporarily):
   ```bash
   python backend/app/services/data_processing.py
   ```
2. Load all 9 processed CSVs into the running `postgres` container and register the 3 pre-trained models:
   ```bash
   docker compose exec backend python app/services/db_loader.py
   docker compose exec backend python app/utils/register_existing_models.py
   ```
   Expected `db_loader.py` output:
   `DB Load Complete | batch_id=1 | already_imported=False | all_counts_match=True | total_orphans=0 | raw_unchanged=True`

---

## 5. Verification URLs (After Startup)
- **Frontend UI:** `http://localhost:3000`
- **Backend Health (via Nginx proxy):** `http://localhost:3000/api/health`
- **Backend Direct Health:** `http://127.0.0.1:8000/api/health`
- **Swagger API Docs:** `http://localhost:3000/docs`
