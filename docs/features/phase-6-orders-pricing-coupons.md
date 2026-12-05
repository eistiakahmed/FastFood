# Phase 6: Orders, Pricing & Coupons Specification

## Scope
Implements atomic order placement, order lifecycle state machine, and coupon management:
- `POST /api/v1/orders` — Single ACID transaction: validates cart, address, restaurant open/approved, item availability, conditional atomic coupon increment, price snapshot in `order_items`, `Payment(pending)`, and clears cart.
- `GET /api/v1/orders` — Paginated order list scoped to Customer or Restaurant Owner.
- `GET /api/v1/orders/:id` — Strictly scoped order detail (Customer, Restaurant Owner, assigned Rider, or Admin).
- `PATCH /api/v1/orders/:id/status` — Enforces `ALLOWED_ORDER_TRANSITIONS` state machine + role/ownership checks + atomic status update + automatic `refunded` payment status on `CANCELLED`/`REJECTED`.
- `POST /api/v1/coupons` — Admin creates coupon (`percentage` or `fixed`).
- `POST /api/v1/coupons/validate` — Customer validates coupon against current cart and previews discount/total.

## Concurrency & Integrity Guarantees
- **Last-coupon race condition**: Conditional SQL `UPDATE coupons SET used_count = used_count + 1 WHERE id = $1 AND (usage_limit IS NULL OR used_count < usage_limit)`.
- **Concurrent status transitions**: Conditional `updateMany({ where: { id, status: fromStatus } })` inside transaction.
- **Price snapshot**: `order_items.unit_price` freezes menu prices at order time.
