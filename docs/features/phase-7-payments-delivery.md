# Phase 7: Payments & Delivery Specification

## Scope
Implements online payment confirmation, rider availability, and race-safe delivery assignment & lifecycle:
- `POST /api/v1/orders/:id/payment` — Customer confirms online payment (`bkash` / `card`) via `PaymentGatewayAdapter` (idempotent if already `paid`; rejects `cod` with `400`).
- `GET /api/v1/deliveries/available` — Rider lists `READY_FOR_PICKUP` orders not yet assigned.
- `POST /api/v1/deliveries/:orderId/accept` — Race-safe delivery claim using `Delivery.orderId @unique` inside a transaction; second rider receives `409 Order already assigned`.
- `PATCH /api/v1/deliveries/:id/status` — Rider transitions `assigned → picked_up → delivered`. On `delivered`, atomically sets `deliveredAt`, `order.status = DELIVERED`, marks `cod` payment `paid`, and restores `riderProfile.isAvailable = true`.
- `PATCH /api/v1/riders/me/availability` — Rider toggles availability and updates location/vehicle type.
