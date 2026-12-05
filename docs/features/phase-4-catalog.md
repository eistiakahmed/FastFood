# Phase 4: Catalog (Categories, Restaurants, Menu Items) & Redis Caching

## Scope
Implements the 10 catalog endpoints with RBAC, ownership verification, soft deletes, pagination/filtering, and Redis caching:
- `GET /api/v1/categories` — List all categories (Any authenticated user)
- `POST /api/v1/categories` — Create category (Admin only; `409` on duplicate)
- `GET /api/v1/restaurants` — Paginated search (`category`, `rating`, `isOpen`, `lat`/`lng`/`radius`, `keyword`, `sort`: `rating|distance|name`) with Redis cache (`restaurants:list:<hash>`, TTL 60s)
- `GET /api/v1/restaurants/:id` — Restaurant details (hides soft-deleted and unapproved restaurants from non-owner/non-admin)
- `GET /api/v1/restaurants/:id/menu` — Menu items grouped by category with Redis cache (`restaurant:<id>:menu`, TTL 120s)
- `POST /api/v1/restaurants` — Create restaurant (Owner only; starts with `isApproved: false`)
- `PATCH /api/v1/restaurants/:id` — Update restaurant or toggle `isOpen` (Owner of restaurant or Admin)
- `POST /api/v1/restaurants/:id/menu-items` — Add menu item (Owner of restaurant)
- `PATCH /api/v1/menu-items/:id` — Update menu item (Owner of parent restaurant)
- `DELETE /api/v1/menu-items/:id` — Soft-delete menu item (`deletedAt`, `isAvailable: false`)

## Cache Invalidation
Any create/update/soft-delete on restaurants or menu items invalidates `restaurants:list:*` and `restaurant:<id>:menu`. Redis errors degrade gracefully to PostgreSQL queries.
