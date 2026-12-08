# Environment Variables Reference

All runtime secrets and configuration are read from `.env` (excluded from Git via `.gitignore` and from Docker build contexts via `.dockerignore`).

## 1. Root / Backend Variables (`.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `POSTGRES_HOST` | Yes | `localhost` | Database hostname (`localhost` locally, overridden to `postgres` in `docker-compose.yml`) |
| `POSTGRES_PORT` | No | `5432` | PostgreSQL TCP port |
| `POSTGRES_DB` | Yes | `omni_commerce_db` | Target PostgreSQL database name |
| `POSTGRES_USER` | Yes | `postgres` | PostgreSQL role name |
| `POSTGRES_PASSWORD` | Yes | *(none)* | PostgreSQL password (required by `docker-compose.yml`; never commit) |
| `DATABASE_URL` | No | *(auto-built)* | Optional full SQLAlchemy URL; leave blank in `.env` for Docker compatibility |
| `APP_ENV` | No | `development` | `development` or `production` |
| `APP_SECRET_KEY` | Yes | *(placeholder)* | Application secret key (change in production) |
| `CORS_ORIGINS` | No | `http://localhost:5173,http://localhost:3000` | Comma-separated allowed browser origins |
| `MAX_UPLOAD_SIZE_MB` | No | `200` | Maximum dataset upload limit (MB) |
| `TRAINED_MODELS_DIR` | No | `<repo>/trained_models` | Directory containing the 3 `.joblib` ML artifacts |
| `RAW_DATA_DIR` | No | `<repo>/datasets/raw` | Raw Olist CSV directory |
| `PROCESSED_DATA_DIR` | No | `<repo>/datasets/processed` | Cleaned CSV directory |
| `REPORTS_DIR` | No | `<repo>/reports` | Generated reports directory |
| `BACKEND_PORT` | No | `8000` | Host port mapped to backend port `8000` in Docker Compose |
| `FRONTEND_PORT` | No | `3000` | Host port mapped to frontend Nginx port `80` in Docker Compose |
| `KAGGLE_USERNAME` | No | *(unset)* | Optional Kaggle username for automated download |
| `KAGGLE_KEY` | No | *(unset)* | Optional Kaggle API token for automated download |

## 2. Frontend Build Variable (`frontend/.env.example`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `""` (empty) | Leave empty in Docker (Nginx proxies `/api/*` to `backend:8000`) or Vite dev proxy; set e.g. `http://127.0.0.1:8012` when hosting frontend standalone |

**Security Note:** Never place database passwords, `APP_SECRET_KEY`, or private tokens into `VITE_*` variables, as Vite embeds `VITE_*` values into client-side JavaScript.
