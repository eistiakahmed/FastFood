# FoodNest Backend

Online Food Delivery Platform backend built with Node.js, TypeScript, Express.js, PostgreSQL, Prisma ORM, Redis, and Socket.IO.

## Quick Start

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL and Redis:
   ```bash
   pnpm infra:up
   ```
3. Install dependencies, run migrations, and start the server:
   ```bash
   pnpm install
   pnpm prisma:generate
   pnpm prisma:migrate   # creates tables via the baseline migration
   pnpm dev
   ```
4. Verify health:
   ```bash
   curl http://localhost:5000/health
   ```

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Development server with `tsx watch` |
| `pnpm build` | Compile `@foodnest/shared`, then the app to `dist/` |
| `pnpm start` | Run the compiled server (`node dist/server.js`) |
| `pnpm typecheck` | `tsc --noEmit` across the workspace |
| `pnpm lint` | ESLint across `src/` and `tests/` |
| `pnpm test` | Unit/slice suite — **no database or redis required** (fully mocked) |
| `pnpm test:integration` | Integration suite — **requires running Postgres + Redis** (`pnpm infra:up`) |
| `pnpm infra:up` | Start Postgres + Redis containers (dev profile) |
| `pnpm infra:down` | Stop them |
| `pnpm infra:app:up` | Full production stack: Postgres, Redis, one-shot `migrate`, **api-1 + api-2 replicas behind nginx** |
| `pnpm infra:app:down` | Stop the full stack |
| `pnpm prisma:generate` / `prisma:migrate` / `prisma:seed` | Prisma workflows |

## Environment Variables

See [.env.example](.env.example) for the full annotated list. Everything is validated at boot by a zod schema (`src/config/env.ts`) — the process refuses to start with a clear error if anything is missing or malformed. `REDIS_PASSWORD` is **required** (the compose Redis enforces auth). `HTTP_PORT` selects the nginx entry point for the full stack.

## Architecture

```
routes → middlewares (helmet, CORS, rate-limit, zod validate, auth, RBAC)
       → controllers (thin; asyncHandler wraps every handler)
       → services (business rules, authorization scoping, state machines)
       → repositories (the ONLY layer that touches Prisma)
```

- **Postgres + Prisma** — multi-file schema in `prisma/schema/`, migrations in `prisma/schema/migrations` (this is the folder Prisma resolves for a multi-file schema setup). Money is `Decimal`; status changes use compare-and-swap updates and row locks for concurrency safety.
- **Redis** — three roles: response cache (SCAN-based invalidation, graceful degradation when Redis is down), refresh-token whitelist (rotation with reuse detection), and the distributed rate-limit store.
- **Socket.IO** — JWT-authenticated handshake with a per-connection blocked-user check; rooms `user:<id>`, `owner:<id>`, `riders:online`; the **Redis adapter** fans room events out to every API replica.
- **`@foodnest/shared`** — workspace package holding the `ApiError` contract and the single pricing implementation used by cart, coupon, and order paths.

API docs (dev only): `http://localhost:5000/api-docs` — the OpenAPI spec and Swagger UI are never mounted when `NODE_ENV=production`.

## Testing

- `pnpm test` — fast, hermetic: real Express stack via supertest, repositories and Redis mocked. Covers RBAC, validators, error envelopes, token rotation/replay, cache behavior, socket auth.
- `pnpm test:integration` — no mocks: full flows and **concurrency races** (duplicate cart placement, double payment confirm, rider double-accept) against real Postgres + Redis. This is the suite that exercises `prisma migrate deploy`'s schema and the transaction/locking code paths.
- CI runs both: the `verify` job runs the hermetic suite; the `integration` job boots Postgres/Redis service containers, runs `migrate deploy` + seed, then the integration suite.

## Deployment

`pnpm infra:app:up` builds the image (multi-stage, non-root, with a `/health` HEALTHCHECK) and boots:

```
nginx (HTTP_PORT) ──ip_hash──▶ api-1 ──┐
                    └────────▶ api-2 ──┼──▶ Postgres
        one-shot `migrate` container──┘   Redis (cache, tokens, rate-limit,
                                          socket.io pub/sub)
```

- The `migrate` container runs `prisma migrate deploy` exactly once; replicas gate on its successful exit — two booting replicas can never race migrations.
- `app.set('trust proxy', 1)` matches the single nginx hop, so rate limiting keys on the real client IP behind `X-Forwarded-For`.

### Horizontal scaling

The API replicas are **stateless** — all shared state lives in Redis (cache, refresh tokens, rate limits, socket.io pub/sub via `@socket.io/redis-adapter`). To add a replica:

1. In `infra/docker/docker-compose.yml`, add:
   ```yaml
   api-3:
     <<: *api-base
   ```
2. In `infra/nginx/nginx.conf`, add `server api-3:5000;` to the `upstream foodnest_api` block.

`ip_hash` keeps a client on one replica (required by Socket.IO's long-polling fallback; websocket-only clients work on any replica). Room events broadcast across all replicas through the Redis adapter.

## Documentation

- [Complete System Design](docs/FastFood-Backend-Complete-Design.md)
- [Phase 1: Setup Specification](docs/features/phase-1-setup.md)
- Feature specs for each phase live in [docs/features/](docs/features/)
