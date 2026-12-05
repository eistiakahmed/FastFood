# FoodNest Backend

Online Food Delivery Platform backend built with Node.js, TypeScript, Express.js, PostgreSQL, Prisma ORM, and Redis.

## Quick Start

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL and Redis:
   ```bash
   docker compose up -d
   ```
3. Install dependencies and start the server:
   ```bash
   pnpm install
   pnpm prisma:generate
   pnpm dev
   ```
4. Verify health:
   ```bash
   curl http://localhost:5000/health
   ```

## Scripts

- `pnpm dev` — Run development server with `tsx watch`
- `pnpm build` — Compile TypeScript to `dist/`
- `pnpm typecheck` — Run `tsc --noEmit`
- `pnpm lint` — Run ESLint across `src/` and `tests/`
- `pnpm test` — Run Jest + Supertest suite

## Documentation

- [Complete System Design](docs/FastFood-Backend-Complete-Design.md)
- [Phase 1: Setup Specification](docs/features/phase-1-setup.md)