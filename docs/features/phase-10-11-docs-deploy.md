# Phase 10 & 11: Swagger (OpenAPI 3) Docs, CI/CD & Deployment Specification

## Scope
- **OpenAPI 3 / Swagger UI**:
  - `GET /api-docs` — Interactive Swagger UI
  - `GET /api-docs.json` — Raw OpenAPI 3.0.3 JSON covering all 39 endpoints and `bearerAuth`
- **CI/CD** (`.github/workflows/ci.yml`):
  - Runs on `push` and `pull_request` to `main`: `pnpm install --frozen-lockfile` → `prisma:generate` → `typecheck` → `lint` → `build` → `test` → `docker build`
- **Deployment**:
  - `docker-compose.yml` includes an `api` service (`profiles: ["app"]`) that runs `prisma migrate deploy` before starting `dist/server.js`
  - `nginx/nginx.conf` provides reverse-proxy configuration with gzip and WebSocket upgrade headers for `/socket.io/`
