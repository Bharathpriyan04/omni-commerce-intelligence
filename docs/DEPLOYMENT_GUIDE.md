# Deployment Guide — OMNI-COMMERCE INTELLIGENCE

## 1. Production Architecture & Security Controls

1. **PostgreSQL Isolation:** `docker-compose.yml` does not publish PostgreSQL port `5432` to the public host interface. Database access is restricted to `omni_network`.
2. **Nginx Reverse Proxy (`frontend/nginx.conf`):**
   - Serves the Vite production static bundle (`dist/`) with gzip compression and SPA fallback (`try_files $uri $uri/ /index.html`).
   - Proxies `/api/*`, `/docs`, and `/openapi.json` to `http://backend:8000` so browser clients never need cross-origin credentials or hardcoded backend hostnames.
3. **CORS Restriction:** Set `CORS_ORIGINS` in `.env` to your exact deployed domain(s) (e.g., `https://analytics.yourdomain.com`).
4. **Read-Only Artifacts:** `trained_models/` and `datasets/processed/` are mounted read-only (`:ro`) inside the backend container.
5. **Health Checks & Restart Policies:** All services use `restart: unless-stopped` and native Docker `HEALTHCHECK` probes (`pg_isready`, `/api/health`, Nginx HTTP `200`).

---

## 2. Step-by-Step Deployment on a Target Server

1. **Clone repository & configure secrets:**
   ```bash
   cp .env.example .env
   # Edit .env: set strong POSTGRES_PASSWORD, APP_SECRET_KEY, APP_ENV=production, and CORS_ORIGINS
   ```
2. **Place `trained_models/*.joblib` and `datasets/processed/*.csv` on the host.**
   - Raw CSVs (`datasets/raw/`) are only needed if running `data_processing.py` from scratch.
3. **Build and start containers:**
   ```bash
   docker compose build
   docker compose up -d
   ```
4. **Verify container health:**
   ```bash
   docker compose ps
   curl -fsS http://127.0.0.1:3000/api/health
   ```
   Expected response:
   ```json
   {"status":"healthy","service":"Omni-Commerce Intelligence API","version":"1.0.0","database":"connected","models_loaded":3}
   ```
5. **Load processed data (first deployment only):**
   ```bash
   docker compose exec backend python app/services/db_loader.py
   docker compose exec backend python app/utils/register_existing_models.py
   ```
6. **Verify persistence across container restarts:**
   ```bash
   docker compose restart
   curl -fsS http://127.0.0.1:3000/api/dashboard/summary
   ```

---

## 3. Platform-Specific Notes & Limitations

- **Windows Docker Desktop:** Ensure WSL 2 backend is enabled and `.env` uses LF or standard `KEY=VALUE` formatting; `backend/Dockerfile` automatically strips `\r` line endings from `docker-entrypoint.sh`.
- **Reverse Proxy / TLS:** In internet-facing production deployments, place Caddy, Traefik, or an external HTTPS load balancer in front of port `3000` (or bind `127.0.0.1:3000:80`).
- **Memory Sizing:** Loading the 3 Joblib artifacts and running PostgreSQL aggregations comfortably requires at least `2 GB` RAM allocated to Docker.
