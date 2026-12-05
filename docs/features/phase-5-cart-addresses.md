# Phase 5: Cart & Addresses Specification

## Scope
Implements Customer-only delivery address and shopping cart endpoints:
- `POST /api/v1/addresses` — Add delivery address (atomically unsets old `isDefault` when `isDefault: true`)
- `GET /api/v1/addresses` — List authenticated customer's addresses
- `POST /api/v1/cart/items` — Add item to cart; enforces single-restaurant rule (`409` on mismatch unless `clearCart: true`)
- `GET /api/v1/cart` — View cart with server-calculated `subtotal`, `deliveryFee`, and `total`
- `PATCH /api/v1/cart/items/:id` — Update item quantity (`1..50`) with ownership check
- `DELETE /api/v1/cart/items/:id` — Remove item with ownership check; resets `cart.restaurantId = null` when empty

## Security Controls
- Strict `CUSTOMER` RBAC on all `/addresses` and `/cart` endpoints
- IDOR prevention: `PATCH`/`DELETE /cart/items/:id` verifies `cartItem.cart.customerId === req.user.id`
- Zero client price trust: totals computed exclusively from PostgreSQL `MenuItem.price` and `DELIVERY_FEE`
