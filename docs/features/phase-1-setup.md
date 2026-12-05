# Phase 1: Foundation & Setup Specification (TypeScript + pnpm)

## Scope
Establishes the production-grade Node.js + TypeScript + Express.js foundation for FoodNest:
- Package management via `pnpm` and strict TypeScript (`strict: true`)
- Environment schema validation (`src/config/env.ts`) using Zod (fails fast on missing/invalid config)
- Structured logging (`src/config/logger.ts`) via Winston + HTTP request logging via Morgan
- PostgreSQL (`src/config/db.ts`) & Redis (`src/config/redis.ts`) clients with graceful shutdown
- Centralized typed error handling (`src/utils/ApiError.ts`, `src/utils/asyncHandler.ts`, `src/middlewares/errorHandler.ts`)
- Security middleware (`helmet`, `cors` whitelist, JSON body limit)
- Health check endpoint (`GET /health` and `GET /api/v1/health`) reporting app, database, and Redis status
- Multi-stage Docker build (`Dockerfile`) and Compose stack (`postgres:16-alpine`, `redis:7-alpine`)

## API Contract: Health Check
- `GET /health` and `GET /api/v1/health`
- **200 OK** (when DB & Redis are reachable):
  ```json
  {
    "success": true,
    "message": "Service is healthy",
    "data": {
      "status": "ok",
      "uptime": 12.34,
      "timestamp": "2026-12-05T15:35:00.000Z",
      "services": {
        "database": "up",
        "redis": "up"
      }
    }
  }
  ```
- **503 Service Unavailable** when any dependency is down (`status: "degraded"`).
