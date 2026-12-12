# FoodNest Backend API

Production-grade Online Food Delivery Platform backend built with **Node.js**, **TypeScript**, **Express.js**, **PostgreSQL**, **Prisma ORM**, **Redis**, and **Socket.IO**.

---

## Tech Stack

- **Runtime & Language**: Node.js 20+ (LTS), TypeScript (`strict: true`), `pnpm` workspaces
- **Framework**: Express.js, Zod validation, Helmet, CORS, `express-rate-limit` (Redis-backed)
- **Database**: PostgreSQL 16 + Prisma ORM (multi-file schema in `prisma/schema/`, SQL `CHECK` constraints)
- **Caching & State**: Redis 7 (O(1) versioned catalog cache, `singleFlight` stampede protection, auth cache, refresh token rotation, `Idempotency-Key` checkout lock, distributed payment lock)
- **Real-Time**: Socket.IO with `@socket.io/redis-adapter`, `connectionStateRecovery`, and JWT handshake auth
- **Payments & Media**: bKash Tokenized Checkout (`grant`/`refresh`/`create`/`execute`/`query` + callback) & COD, Multer + Cloudinary image upload
- **Observability**: `X-Request-Id` correlation, Winston + Morgan logging, Prometheus `/metrics`, optional Sentry error tracking, `/health` readiness probe
- **Infrastructure**: Docker, multi-replica Compose (`api-1`, `api-2`, one-shot `migrate`), Nginx sticky reverse proxy (`ip_hash` + WebSocket support)

---

## Project Structure

```text
├── infra/
│   ├── docker/
│   │   ├── Dockerfile
│   │   └── docker-compose.yml
│   └── nginx/
│       └── nginx.conf
├── packages/
│   └── shared/                 # @foodnest/shared (ApiError, pricing utilities)
├── prisma/
│   ├── schema/                 # base.prisma, enums.prisma, user.prisma, restaurant.prisma, order.prisma
│   ├── migrations/
│   └── seed.ts
└── src/
    ├── app.ts                  # Express app, security middleware, /health, /metrics, /api-docs
    ├── server.ts               # HTTP server + Socket.IO + graceful shutdown
    ├── config/                 # env.ts, db.ts, redis.ts, logger.ts, metrics.ts, sentry.ts, swagger.ts
    ├── constants/              # roles.ts, orderStatus.ts
    ├── controllers/            # Thin HTTP adapters
    ├── middlewares/            # auth.ts, role.ts, validate.ts, rateLimit.ts, requestId.ts, errorHandler.ts
    ├── repositories/           # Prisma queries & ACID transactions
    ├── routes/                 # /api/v1/* route definitions
    ├── services/               # Business logic, caching, bKash & Cloudinary integrations
    ├── sockets/                # Socket.IO server & room-targeted event emitters
    ├── utils/                  # ApiError, asyncHandler, cache, jwt, pricing, duration
    └── validators/             # Zod schemas
```

---

## Quick Start (Local Development)

1. **Copy environment variables**:
   ```bash
   cp .env.example .env
   ```
2. **Start PostgreSQL & Redis via Docker**:
   ```bash
   pnpm infra:up
   ```
3. **Install dependencies, generate Prisma client, migrate & seed**:
   ```bash
   pnpm install
   pnpm prisma:generate
   pnpm prisma:migrate
   pnpm prisma:seed
   ```
4. **Run the development server**:
   ```bash
   pnpm dev
   ```
5. **Verify**:
   - Health: `GET http://localhost:5000/health`
   - Swagger UI (non-production): `http://localhost:5000/api-docs`
   - Prometheus Metrics: `GET http://localhost:5000/metrics`

### Multi-Replica Production Stack (Docker + Nginx)
```bash
pnpm infra:app:up
```
Runs `postgres`, `redis`, one-shot `migrate`, `api-1`, `api-2`, and `nginx` (on `HTTP_PORT`, default `8080`).

---

## Available Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` | Start dev server with `tsx watch` |
| `pnpm build` | Build `@foodnest/shared` and compile `src/` to `dist/` |
| `pnpm start` | Run compiled `dist/server.js` |
| `pnpm typecheck` | Build `@foodnest/shared` and run `tsc --noEmit` |
| `pnpm lint` | Run ESLint across `src/` |
| `pnpm format` | Format TypeScript files with Prettier |
| `pnpm infra:up` / `infra:down` | Start/stop local Postgres & Redis containers |
| `pnpm infra:app:up` / `infra:app:down` | Start/stop full multi-replica Nginx + API stack |
| `pnpm prisma:generate` | Generate Prisma Client |
| `pnpm prisma:migrate` | Run Prisma migrations |
| `pnpm prisma:seed` | Run idempotent database seed |
| `pnpm web:dev` | Start the Next.js web app on http://localhost:3000 |
| `pnpm web:build` / `web:test` / `web:typecheck` / `web:lint` | Build, test, typecheck and lint `apps/web` |

---

## Web App (`apps/web`)

Next.js 16 (App Router) + TypeScript + Tailwind. Features live in `src/features/<name>` and are
imported only through their `index.ts`. Auth uses an httpOnly refresh cookie via `/api/auth/*`;
the access token stays in memory.

```bash
cp apps/web/.env.example apps/web/.env.local   # NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SOCKET_URL
pnpm infra:up && pnpm dev                       # backend on :5000
pnpm web:dev                                    # web on :3000 (matches backend CORS_ORIGIN)
```

---

## API Overview (`/api/v1`)

- **Auth & Users**: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /users/me`, `PATCH /users/me`
- **Addresses**: `POST /addresses`, `GET /addresses`
- **Catalog & Uploads**: `GET/POST /categories`, `GET/POST /restaurants`, `GET/PATCH /restaurants/:id`, `GET /restaurants/:id/menu`, `POST /restaurants/:id/menu-items`, `PATCH/DELETE /menu-items/:id`, `POST /uploads`
- **Cart**: `GET /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:id`
- **Orders, Coupons & Payments**: `POST /orders` (supports `Idempotency-Key`), `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/status`, `POST /orders/:id/payment`, `GET /payments/bkash/callback`, `POST /coupons`, `POST /coupons/validate`
- **Delivery & Riders**: `GET /deliveries/available`, `POST /deliveries/:orderId/accept`, `PATCH /deliveries/:id/status`, `PATCH /riders/me/availability`
- **Reviews & Admin**: `POST /orders/:id/reviews`, `GET /restaurants/:id/reviews`, `GET /admin/orders`, `PATCH /admin/users/:id/status`, `PATCH /admin/restaurants/:id/approve`
- **System**: `GET /health`, `GET /api/v1/health`, `GET /metrics`

---

## Real-Time Events (Socket.IO)

Authenticate via `auth: { token: "<accessToken>" }` or `Authorization: Bearer <accessToken>`:
- `order:new` → Restaurant owner room (`owner:<ownerId>`)
- `order:status` → Customer room (`user:<customerId>`)
- `delivery:available` → Available riders (`riders:online`)
- `delivery:status` → Customer & restaurant owner rooms
- `rider:location` → Customer room (throttled & verified against active delivery)
