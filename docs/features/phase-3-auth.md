# Phase 3: Authentication, Users & Security Middlewares Specification

## Scope
Implements JWT authentication, Redis-backed refresh token rotation, RBAC, Zod validation, rate limiting, and user profile endpoints:
- `POST /api/v1/auth/register` — Registers `customer`, `owner`, or `rider` (`admin` returns `403`). Auto-creates `RiderProfile` in a transaction for riders.
- `POST /api/v1/auth/login` — Authenticates via email or Bangladeshi phone (`01XXXXXXXXX`) + password. Rejects `blocked` users (`403`).
- `POST /api/v1/auth/refresh` — Verifies refresh token `jti` in Redis, deletes old token, and issues rotated access + refresh tokens.
- `POST /api/v1/auth/logout` — Requires Bearer access token; deletes refresh token `jti` from Redis.
- `GET /api/v1/users/me` — Returns authenticated user's profile (without `passwordHash`).
- `PATCH /api/v1/users/me` — Updates authenticated user's `name` and/or `phone` (enforces phone uniqueness).

## Security Controls
- `authenticate` middleware verifies JWT and checks live `user.status !== 'blocked'` in PostgreSQL.
- `requireRole(...roles)` enforces RBAC (`403 Access denied`).
- `authLimiter` (20 req / 15 min) and `apiLimiter` (200 req / 15 min) backed by Redis (`rate-limit-redis`).
