# Phase 8: Reviews & Admin Specification

## Scope
Implements customer order reviews with automatic restaurant rating recalculation and platform administration endpoints:
- `POST /api/v1/orders/:id/reviews` — Customer reviews own `DELIVERED` order once (`orderId @unique`); transactionally recalculates `Restaurant.ratingAvg` and invalidates catalog cache.
- `GET /api/v1/restaurants/:id/reviews` — Paginated restaurant reviews.
- `GET /api/v1/admin/orders` — Admin lists all orders with `status`, `restaurantId`, and `customerId` filters.
- `PATCH /api/v1/admin/users/:id/status` — Admin blocks/unblocks users (prevents self-modification).
- `PATCH /api/v1/admin/restaurants/:id/approve` — Admin approves/unapproves restaurants and invalidates catalog cache.
