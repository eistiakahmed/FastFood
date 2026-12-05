# Phase 9: Real-Time (Socket.IO) Specification

## Scope
Implements JWT-authenticated real-time notifications via Socket.IO attached to the HTTP server in `src/server.ts`:
- **Handshake Auth**: Verifies JWT (`handshake.auth.token` or `Authorization: Bearer <token>`) and rejects `blocked` users.
- **Rooms**:
  - `user:<userId>` — All connected users
  - `owner:<userId>` — Restaurant owners
  - `riders:online` — Riders
- **Events**:
  - `order:new` → `owner:<ownerId>` when an order is placed
  - `order:status` → `user:<customerId>` on order or delivery status change
  - `delivery:available` → `riders:online` when order reaches `READY_FOR_PICKUP`
  - `delivery:status` → `user:<customerId>` and `owner:<ownerId>` when rider updates delivery status
  - `rider:location` → `user:<customerId>` when rider emits coordinates
