# FastFood – Food Delivery Backend: Complete System Design

**Assessment:** Kaizen-7 System Design Assessment
**Stack:** Node.js · Express.js · PostgreSQL · Prisma ORM · Redis · JWT · Socket.IO
**Scope:** Backend design (no frontend). Implementation roadmap included for later build.

> This document supersedes the earlier shorter version. It covers every item required by the assessment, plus business rules, edge cases, schema, security, and an implementation plan.

---

## Table of Contents

0. Assessment Requirement Mapping
1. Project Overview
2. User Roles & Permissions
3. Core Features (Detailed)
4. Non-Functional Requirements
5. SDA Workflow
6. Database Design (ERD)
7. Backend Architecture
8. Complete API List
9. Detailed Design of 3 APIs
10. Business Rules & Edge Cases
11. Error Handling Standard
12. Security Design
13. Project Setup (Env, Folder Structure, Tech Stack)
14. Prisma Schema
15. Implementation Roadmap
16. Testing Strategy
17. Deployment Plan
18. Future Scope
19. Final PDF Submission Checklist

---

## 0. Assessment Requirement Mapping

| Assessment requirement | Where it is covered |
|---|---|
| Project name, target users, main purpose | Section 1 |
| 5–8 core features | Section 3 (8 features) |
| User roles | Section 2 |
| SDA workflow with Client, API/Backend, layers, Database, request/response flow | Section 5 (+ diagram image) |
| Brief explanation of each important step | Section 5.2 |
| ERD, minimum 6 entities, PK, FK, relationships, important fields | Section 6 (14 entities, + diagram image) |
| 1:1, 1:N, M:N relationships | Section 6.4 |
| Backend API design, minimum 10 APIs | Section 8 (30 APIs) |
| 3 APIs with request, auth, success, error responses | Section 9 |
| Backend architecture with layer responsibilities | Section 7 |
| Single PDF containing 7 sections | Section 19 |

---

## 1. Project Overview

| Item | Details |
|---|---|
| **Project name** | **FoodNest** – Online Food Delivery Platform |
| **Target users** | Customers (people ordering food), Restaurant Owners, Delivery Riders, Platform Admins |
| **Main purpose** | A backend platform that connects customers, restaurants and riders so that food can be browsed, ordered, paid for, prepared, delivered and reviewed in one coordinated system. |

### 1.1 Problem Statement
- Customers want a fast, reliable way to browse menus and get food delivered.
- Restaurants want to receive orders digitally without phone calls and manage their own menu and availability.
- Riders need a clear flow to find ready orders, accept them and update delivery progress.
- The platform needs administrative control over users, restaurants, coupons and orders.

### 1.2 Goals
- Secure, role-based access for four types of users.
- Accurate order and price calculation with atomic (transactional) writes.
- Clear order and delivery status lifecycle.
- Real-time status notifications to customer, restaurant and rider.
- Clean layered architecture that is easy to test and extend.

### 1.3 Out of Scope (for this assessment)
- Frontend/mobile UI
- Real payment gateway credentials (gateway is represented by an adapter interface)
- Route optimization and advanced rider matching algorithms
- Multi-city / multi-currency support

---

## 2. User Roles & Permissions

| Role | Description |
|---|---|
| **Customer** | Orders food, manages cart and addresses, pays, tracks order, reviews |
| **Restaurant Owner** | Owns one or more restaurants, manages menu, processes incoming orders |
| **Rider** | Delivers orders; toggles availability; updates delivery status |
| **Admin** | Platform operator; manages users, categories, coupons; sees everything |

### 2.1 Permission Matrix

| Action | Customer | Owner | Rider | Admin |
|---|:--:|:--:|:--:|:--:|
| Register / login / refresh | ✅ | ✅ | ✅ | ✅ (login only) |
| View own profile | ✅ | ✅ | ✅ | ✅ |
| Manage own addresses | ✅ | – | – | – |
| Browse restaurants & menus | ✅ | ✅ | ✅ | ✅ |
| Create / edit own restaurant | – | ✅ | – | ✅ |
| Add / edit own menu items | – | ✅ | – | ✅ |
| Manage categories | – | – | – | ✅ |
| Manage cart | ✅ | – | – | – |
| Place order | ✅ | – | – | – |
| View own order | ✅ | ✅ (own restaurant) | ✅ (assigned) | ✅ (all) |
| Accept / prepare / reject order | – | ✅ (own restaurant) | – | ✅ |
| Cancel order | ✅ (before ACCEPTED) | ✅ (reject) | – | ✅ |
| Pay for order | ✅ | – | – | – |
| See available deliveries | – | – | ✅ | – |
| Accept delivery / update delivery status | – | – | ✅ | – |
| Write review | ✅ (own delivered order) | – | – | – |
| Create coupons | – | – | – | ✅ |
| Block/unblock users, approve restaurants | – | – | – | ✅ |
| View all orders / reports | – | – | – | ✅ |

> Admin accounts cannot self-register. They are created by seed script or by another admin.

---

## 3. Core Features (Detailed)

### Feature 1 – Authentication & Authorization
- Register with name, email, phone, password and role (`customer`, `owner`, `rider`).
- Login with email (or phone) + password. Returns access token (15 min) and refresh token (7 days).
- Refresh endpoint issues a new access token; logout invalidates the refresh token (stored/blacklisted in Redis).
- Passwords hashed with bcrypt (cost 10–12).
- Role-Based Access Control middleware on all protected routes.
- Blocked users (`status = blocked`) cannot log in or use existing tokens.

### Feature 2 – Restaurant & Menu Management
- Owner creates restaurant (starts as pending until admin approval; `is_open` toggle for owner).
- Admin manages food categories.
- Owner adds, edits, hides (availability) and soft-deletes menu items.
- Each menu item belongs to exactly one restaurant and one category.
- Price is a positive decimal; image URL optional.

### Feature 3 – Search & Browse
- List restaurants with filters: category, rating, open now, nearby (lat/lng + radius), keyword.
- Pagination (`page`, `limit`) and sorting (`rating`, `distance`, `name`).
- View restaurant details and its available menu grouped by category.
- Frequently-read data (restaurant list, menu) cached in Redis with short TTL.

### Feature 4 – Cart Management
- One active cart per customer.
- A cart contains items from **one restaurant only**; adding an item from a different restaurant returns a conflict (or optionally clears the cart after confirmation).
- Add item, change quantity, remove item, view cart with live totals.

### Feature 5 – Order Placement & Lifecycle
- Order created from the cart, with a delivery address, payment method and optional coupon.
- Server calculates `subtotal`, `delivery_fee`, `discount`, `total`; client-sent prices are never trusted.
- Order, order items and payment record are saved in **one database transaction**.
- Status lifecycle: `PLACED → ACCEPTED → PREPARING → READY_FOR_PICKUP → PICKED_UP → DELIVERED`, with `CANCELLED` and `REJECTED` branches.
- Every status change is validated against an allowed-transition table.

### Feature 6 – Payment
- Methods: Cash on Delivery (`cod`), `bkash`, `card`.
- Payment record created with status `pending` at order time.
- Online methods: gateway adapter returns a transaction ID; callback/webhook confirms `paid` or `failed`.
- COD is marked `paid` automatically when the rider marks the delivery `delivered`.
- Refund: if a paid order is cancelled/rejected, payment becomes `refunded`.

### Feature 7 – Delivery Management
- When an order becomes `READY_FOR_PICKUP`, it appears in the list of available deliveries for riders.
- Rider accepts an order; the first successful accept wins (race-condition safe).
- A `deliveries` row is created at accept time with status `assigned`.
- Rider updates status to `picked_up`, then `delivered`.
- Rider availability and current location are kept in `rider_profiles`.

### Feature 8 – Reviews, Ratings & Coupons
- Customer may review only their own **delivered** order, once per order (1–5 rating + optional comment).
- Restaurant `rating_avg` is recalculated after each new review.
- Admin creates coupons (percentage or fixed) with expiry and usage limit.
- Coupon is validated (active, not expired, usage limit not reached) during order placement.

---

## 4. Non-Functional Requirements

| Category | Requirement |
|---|---|
| **Performance** | Typical read API < 300 ms; list endpoints paginated; DB indexes on hot columns; Redis cache for browse data |
| **Scalability** | Stateless API servers (JWT) so they can scale horizontally behind a load balancer |
| **Reliability** | DB transactions for multi-table writes; idempotent payment callbacks; graceful error handling |
| **Security** | bcrypt, JWT, RBAC, input validation, rate limiting, Helmet, CORS whitelist (see Section 12) |
| **Maintainability** | Layered architecture, consistent naming, ESLint + Prettier, Swagger docs |
| **Observability** | Structured logs (Winston), request logging (Morgan), health-check endpoint |
| **Data integrity** | FK constraints, unique constraints, enums for statuses, price snapshot in `order_items` |
| **Testability** | Services independent from Express objects; unit + integration tests |

---

## 5. SDA Workflow

### 5.1 Diagram

![SDA Workflow – Place Order](food-delivery-sda-workflow.png)

> The assessment requires the diagram to be created with Draw.io / Excalidraw / dbdiagram.io. Rebuild this diagram in one of those tools using the layout above and the text flow below. It must show: **Client, API/Backend, backend layers, Database, request/response flow**.

### 5.2 Primary workflow: Place Order (`POST /api/v1/orders`)

```
Customer (Client App)
        ↓
POST /api/v1/orders  (Authorization: Bearer <token>)
        ↓
Route                 orders.routes.js
        ↓
Auth Middleware       verify JWT → req.user
        ↓
Role Middleware       role must be "customer"
        ↓
Validation Middleware cartId, addressId, paymentMethod, couponCode?
        ↓
Order Controller
        ↓
Order Service
   ├─ 1. load cart + items (must belong to user, not empty)
   ├─ 2. verify address belongs to user
   ├─ 3. verify restaurant approved & open
   ├─ 4. verify every item exists & is available
   ├─ 5. validate coupon (active, not expired, limit not reached)
   ├─ 6. calculate subtotal, delivery_fee, discount, total
   ├─ 7. BEGIN TRANSACTION
   │      insert orders → insert order_items (price snapshot)
   │      → insert payments (pending) → increment coupon use → clear cart
   │      COMMIT
   └─ 8. emit "order:new" to restaurant owner (Socket.IO)
        ↓
Repository / Prisma ORM
        ↓
PostgreSQL
        ↓
201 Created JSON response
        ↓
Customer
```

| Step | What happens |
|---|---|
| **Client** | Sends request with JWT in `Authorization` header and JSON body. |
| **Route** | Matches method + path, runs the middleware chain, then the controller. |
| **Auth middleware** | Verifies token signature/expiry, loads user, rejects blocked users. `401` if invalid. |
| **Role middleware** | Confirms the role is allowed for this endpoint. `403` otherwise. |
| **Validation middleware** | Validates body/params/query with Joi or Zod. `400/422` on failure. |
| **Controller** | Thin adapter: extracts input, calls the service, formats the HTTP response. No business logic. |
| **Service** | Owns all rules: ownership checks, availability, coupon logic, price math, transaction orchestration, notifications. |
| **Repository / ORM** | Only layer that touches the database; exposes methods like `createOrder`, `findCartWithItems`. |
| **Database** | Enforces constraints; the transaction guarantees all-or-nothing saving. |
| **Response** | `201` with order summary. Errors flow to the central error handler. |

### 5.3 Secondary workflow: Rider Updates Delivery (`PATCH /api/v1/deliveries/:id/status`)

```
Rider → PATCH /deliveries/:id/status {status}
      → Auth → Role(rider) → Validation
      → Delivery Controller → Delivery Service
           ├─ load delivery (must belong to this rider)
           ├─ check allowed transition (assigned→picked_up→delivered)
           ├─ TRANSACTION: update delivery + order status
           │     if delivered: mark COD payment paid, set rider available
           └─ emit socket event to customer & restaurant
      → Repository → PostgreSQL → 200 OK
```

### 5.4 Secondary workflow: Login (`POST /api/v1/auth/login`)

```
Client → POST /auth/login {email, password}
       → Validation → Auth Controller → Auth Service
            ├─ find user by email (Repository)
            ├─ check status != blocked
            ├─ bcrypt.compare(password, hash)
            ├─ sign access token (15m) + refresh token (7d)
            └─ store refresh token id in Redis
       → 200 OK { user, accessToken, refreshToken }
```

---

## 6. Database Design (ERD)

### 6.1 Diagram

![ERD](food-delivery-erd.png)

> The assessment requires the ERD to be created with Draw.io / Excalidraw / dbdiagram.io. The DBML code shared earlier can be pasted into dbdiagram.io to produce it.

### 6.2 Entity Dictionary

Legend: **PK** primary key · **FK** foreign key · **UQ** unique · **NN** not null

#### `users`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| name | varchar(60) | NN | |
| email | varchar | UQ, NN | |
| phone | varchar | UQ, NN | |
| password_hash | varchar | NN | bcrypt |
| role | enum(customer, owner, rider, admin) | NN, default customer | |
| status | enum(active, blocked) | NN, default active | |
| created_at | timestamp | default now() | |

#### `addresses`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| user_id | uuid | FK → users.id, NN | |
| label | varchar | | Home / Office |
| address_line | text | NN | |
| lat, lng | decimal(9,6) | | |
| is_default | boolean | default false | |

#### `rider_profiles`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| user_id | uuid | FK → users.id, UQ, NN | 1:1 |
| vehicle_type | varchar | | bike / bicycle |
| is_available | boolean | default false | |
| current_lat, current_lng | decimal(9,6) | | |

#### `restaurants`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| owner_id | uuid | FK → users.id, NN | |
| name | varchar | NN | |
| description | text | | |
| address | text | NN | |
| lat, lng | decimal(9,6) | | |
| opening_time, closing_time | time | | |
| is_open | boolean | default true | |
| rating_avg | decimal(2,1) | default 0 | recalculated on review |
| deleted_at | timestamp | | soft delete |

#### `categories`
| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| name | varchar | UQ, NN |

#### `menu_items`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| restaurant_id | uuid | FK → restaurants.id, NN | |
| category_id | uuid | FK → categories.id, NN | |
| name | varchar | NN | |
| description | text | | |
| price | decimal(10,2) | NN, > 0 | |
| is_available | boolean | default true | |
| image_url | varchar | | |
| deleted_at | timestamp | | soft delete |

#### `carts`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| customer_id | uuid | FK → users.id, UQ, NN | 1:1 |
| restaurant_id | uuid | FK → restaurants.id | cart is bound to one restaurant |
| updated_at | timestamp | | |

#### `cart_items`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| cart_id | uuid | FK → carts.id, NN | |
| menu_item_id | uuid | FK → menu_items.id, NN | |
| quantity | int | NN, ≥ 1 | |
| | | UQ (cart_id, menu_item_id) | no duplicate rows |

#### `coupons`
| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| code | varchar | UQ, NN |
| discount_type | enum(percentage, fixed) | NN |
| discount_value | decimal(10,2) | NN |
| expires_at | timestamp | |
| usage_limit | int | |

#### `orders`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| customer_id | uuid | FK → users.id, NN | |
| restaurant_id | uuid | FK → restaurants.id, NN | |
| address_id | uuid | FK → addresses.id, NN | |
| coupon_id | uuid | FK → coupons.id, nullable | |
| status | enum(order_status) | NN, default PLACED | |
| subtotal | decimal(10,2) | NN | |
| delivery_fee | decimal(10,2) | NN, default 0 | |
| discount | decimal(10,2) | NN, default 0 | |
| total | decimal(10,2) | NN | subtotal + fee − discount |
| placed_at | timestamp | default now() | |

#### `order_items`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| order_id | uuid | FK → orders.id, NN | |
| menu_item_id | uuid | FK → menu_items.id, NN | |
| quantity | int | NN | |
| unit_price | decimal(10,2) | NN | **price snapshot** at order time |

#### `payments`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| order_id | uuid | FK → orders.id, UQ, NN | 1:1 |
| method | enum(cod, bkash, card) | NN | |
| status | enum(pending, paid, failed, refunded) | NN, default pending | |
| amount | decimal(10,2) | NN | |
| transaction_id | varchar | | from gateway |

#### `deliveries`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| order_id | uuid | FK → orders.id, UQ, NN | 1:1 |
| rider_id | uuid | FK → users.id, NN | rider user |
| status | enum(assigned, picked_up, delivered) | NN, default assigned | |
| assigned_at | timestamp | default now() | |
| delivered_at | timestamp | | |

#### `reviews`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | uuid | PK | |
| order_id | uuid | FK → orders.id, UQ, NN | 1:1, one review per order |
| customer_id | uuid | FK → users.id, NN | |
| restaurant_id | uuid | FK → restaurants.id, NN | |
| rating | int | NN, CHECK 1–5 | |
| comment | text | | |
| created_at | timestamp | default now() | |

### 6.3 Enums

| Enum | Values |
|---|---|
| user_role | customer, owner, rider, admin |
| user_status | active, blocked |
| order_status | PLACED, ACCEPTED, PREPARING, READY_FOR_PICKUP, PICKED_UP, DELIVERED, CANCELLED, REJECTED |
| payment_method | cod, bkash, card |
| payment_status | pending, paid, failed, refunded |
| delivery_status | assigned, picked_up, delivered |
| discount_type | percentage, fixed |

### 6.4 Relationships

| From → To | Type | Via |
|---|---|---|
| users → addresses | One-to-many | addresses.user_id |
| users → rider_profiles | **One-to-one** | rider_profiles.user_id (UQ) |
| users → restaurants | One-to-many | restaurants.owner_id |
| restaurants → menu_items | One-to-many | menu_items.restaurant_id |
| categories → menu_items | One-to-many | menu_items.category_id |
| users → carts | **One-to-one** | carts.customer_id (UQ) |
| restaurants → carts | One-to-many | carts.restaurant_id |
| carts → cart_items | One-to-many | cart_items.cart_id |
| users → orders | One-to-many | orders.customer_id |
| restaurants → orders | One-to-many | orders.restaurant_id |
| addresses → orders | One-to-many | orders.address_id |
| coupons → orders | One-to-many | orders.coupon_id |
| orders → order_items | One-to-many | order_items.order_id |
| orders → payments | **One-to-one** | payments.order_id (UQ) |
| orders → deliveries | **One-to-one** | deliveries.order_id (UQ) |
| users (rider) → deliveries | One-to-many | deliveries.rider_id |
| orders → reviews | **One-to-one** | reviews.order_id (UQ) |
| users → reviews | One-to-many | reviews.customer_id |
| restaurants → reviews | One-to-many | reviews.restaurant_id |
| **orders ↔ menu_items** | **Many-to-many** | junction table `order_items` |
| **carts ↔ menu_items** | **Many-to-many** | junction table `cart_items` |

### 6.5 Indexes

| Table | Index | Reason |
|---|---|---|
| users | email (UQ), phone (UQ) | login lookup |
| restaurants | (lat, lng) | nearby search |
| restaurants | owner_id | owner dashboard |
| menu_items | restaurant_id | menu listing |
| menu_items | category_id | category filter |
| cart_items | (cart_id, menu_item_id) UQ | prevent duplicates |
| orders | (customer_id, status) | "my orders" |
| orders | (restaurant_id, status) | restaurant order queue |
| deliveries | rider_id | rider history |
| reviews | restaurant_id | restaurant review list |

### 6.6 Order Status State Machine

```
PLACED ──► ACCEPTED ──► PREPARING ──► READY_FOR_PICKUP ──► PICKED_UP ──► DELIVERED
  │            │
  │            └──► CANCELLED (admin only after accept)
  ├──► CANCELLED (customer, before ACCEPTED)
  └──► REJECTED  (restaurant owner)
```

| Current | Allowed next | Who can do it |
|---|---|---|
| PLACED | ACCEPTED, REJECTED | owner / admin |
| PLACED | CANCELLED | customer / admin |
| ACCEPTED | PREPARING | owner / admin |
| ACCEPTED | CANCELLED | admin |
| PREPARING | READY_FOR_PICKUP | owner / admin |
| READY_FOR_PICKUP | PICKED_UP | rider (via delivery API) |
| PICKED_UP | DELIVERED | rider (via delivery API) |
| DELIVERED, CANCELLED, REJECTED | – (terminal) | – |

### 6.7 Price Calculation

```
subtotal     = Σ (unit_price × quantity)
delivery_fee = flat fee (e.g. 50)   // can later depend on distance
discount     = percentage → subtotal × value / 100 (optionally capped)
               fixed      → value (never more than subtotal)
total        = subtotal + delivery_fee − discount   (never below 0)
```

---

## 7. Backend Architecture

### 7.1 Request Flow

```
Client (Mobile / Web)
        ↓
Nginx / Load Balancer  (HTTPS, gzip)
        ↓
Express App
        ↓
Route → Middleware → Controller → Service → Repository (Prisma) → PostgreSQL
                                     ↓
                           Redis (cache, refresh tokens, rate limit)
                                     ↓
                           Socket.IO (real-time events)
```

### 7.2 Layer Responsibilities

| Layer | Responsibility | Must NOT do |
|---|---|---|
| **Route** | Declare endpoints, attach middleware and controller | Contain logic |
| **Middleware** | Auth, RBAC, validation, rate limit, logging, error handling | Make business decisions |
| **Controller** | Read request, call service, return HTTP response | Business rules, DB queries |
| **Service** | Business logic, transactions, calculations, orchestration, events | Use `req` / `res` |
| **Repository / ORM** | All DB queries; maps DB rows to objects | Business rules |
| **Database** | Persistence, constraints, transactions | – |
| **Utils / Config** | Helpers (ApiError, asyncHandler), env, DB/Redis clients | – |

### 7.3 Real-time Events (Socket.IO)

| Event | Sent to | Trigger |
|---|---|---|
| `order:new` | Restaurant owner room | Order placed |
| `order:status` | Customer room | Any status change |
| `delivery:available` | Online riders | Order becomes READY_FOR_PICKUP |
| `delivery:status` | Customer + restaurant | Rider updates status |
| `rider:location` | Customer | Rider location update (optional) |

Socket connections authenticate with the same JWT.

### 7.4 Caching Strategy

| Data | Key | TTL | Invalidate when |
|---|---|---|---|
| Restaurant list (by filters) | `restaurants:list:<hash>` | 60 s | Restaurant or menu changes |
| Restaurant menu | `restaurant:<id>:menu` | 120 s | Menu item changes |
| Refresh tokens | `refresh:<userId>:<tokenId>` | 7 d | Logout / rotation |
| Rate-limit counters | `rl:<ip>:<route>` | window | auto-expire |

---

## 8. Complete API List

Base URL: `/api/v1` · Response format is described in Section 11.

### 8.1 Auth & User
| # | Method | Endpoint | Purpose | Auth | Role |
|---|---|---|---|---|---|
| 1 | POST | `/auth/register` | Register user | No | – |
| 2 | POST | `/auth/login` | Login, receive tokens | No | – |
| 3 | POST | `/auth/refresh` | New access token from refresh token | No | – |
| 4 | POST | `/auth/logout` | Invalidate refresh token | Yes | Any |
| 5 | GET | `/users/me` | Get own profile | Yes | Any |
| 6 | PATCH | `/users/me` | Update name / phone | Yes | Any |

### 8.2 Addresses
| # | Method | Endpoint | Purpose | Auth | Role |
|---|---|---|---|---|---|
| 7 | POST | `/addresses` | Add delivery address | Yes | Customer |
| 8 | GET | `/addresses` | List own addresses | Yes | Customer |

### 8.3 Restaurants & Menu
| # | Method | Endpoint | Purpose | Auth | Role |
|---|---|---|---|---|---|
| 9 | GET | `/restaurants` | List/search restaurants (category, rating, nearby, keyword, pagination) | Yes | Any |
| 10 | GET | `/restaurants/:id` | Restaurant details | Yes | Any |
| 11 | GET | `/restaurants/:id/menu` | Menu items (grouped by category) | Yes | Any |
| 12 | POST | `/restaurants` | Create restaurant | Yes | Owner |
| 13 | PATCH | `/restaurants/:id` | Update restaurant / toggle `is_open` | Yes | Owner (own), Admin |
| 14 | POST | `/restaurants/:id/menu-items` | Add menu item | Yes | Owner (own) |
| 15 | PATCH | `/menu-items/:id` | Update price / availability | Yes | Owner (own) |
| 16 | DELETE | `/menu-items/:id` | Soft delete menu item | Yes | Owner (own) |
| 17 | GET | `/categories` | List categories | Yes | Any |
| 18 | POST | `/categories` | Create category | Yes | Admin |

### 8.4 Cart
| # | Method | Endpoint | Purpose | Auth | Role |
|---|---|---|---|---|---|
| 19 | POST | `/cart/items` | Add item to cart | Yes | Customer |
| 20 | GET | `/cart` | View cart with totals | Yes | Customer |
| 21 | PATCH | `/cart/items/:id` | Change quantity | Yes | Customer |
| 22 | DELETE | `/cart/items/:id` | Remove item | Yes | Customer |

### 8.5 Orders & Payments
| # | Method | Endpoint | Purpose | Auth | Role |
|---|---|---|---|---|---|
| 23 | POST | `/orders` | Place order from cart | Yes | Customer |
| 24 | GET | `/orders` | List my orders (customer) / restaurant orders (owner) with status filter | Yes | Customer, Owner |
| 25 | GET | `/orders/:id` | Order details and status | Yes | Customer, Owner, Rider, Admin (scoped) |
| 26 | PATCH | `/orders/:id/status` | Accept / reject / prepare / ready / cancel | Yes | Owner, Admin, Customer (cancel) |
| 27 | POST | `/orders/:id/payment` | Initiate / confirm online payment | Yes | Customer |

### 8.6 Delivery
| # | Method | Endpoint | Purpose | Auth | Role |
|---|---|---|---|---|---|
| 28 | GET | `/deliveries/available` | Orders ready for pickup | Yes | Rider |
| 29 | POST | `/deliveries/:orderId/accept` | Rider claims an order (creates delivery) | Yes | Rider |
| 30 | PATCH | `/deliveries/:id/status` | picked_up → delivered | Yes | Rider |
| 31 | PATCH | `/riders/me/availability` | Toggle availability / update location | Yes | Rider |

### 8.7 Reviews, Coupons, Admin
| # | Method | Endpoint | Purpose | Auth | Role |
|---|---|---|---|---|---|
| 32 | POST | `/orders/:id/reviews` | Review a delivered order | Yes | Customer |
| 33 | GET | `/restaurants/:id/reviews` | List restaurant reviews | Yes | Any |
| 34 | POST | `/coupons` | Create coupon | Yes | Admin |
| 35 | POST | `/coupons/validate` | Check a coupon against a cart | Yes | Customer |
| 36 | GET | `/admin/orders` | All orders with filters | Yes | Admin |
| 37 | PATCH | `/admin/users/:id/status` | Block / unblock user | Yes | Admin |
| 38 | PATCH | `/admin/restaurants/:id/approve` | Approve restaurant | Yes | Admin |

### 8.8 System
| # | Method | Endpoint | Purpose | Auth |
|---|---|---|---|---|
| 39 | GET | `/health` | Health check (app, DB, Redis) | No |

> Minimum requirement is 10 APIs; this design lists 39 so the whole system is covered. For the PDF you may show all of them or trim to the most important 15–20.

---

## 9. Detailed Design of 3 APIs

### 9.1 `POST /api/v1/auth/register`

**Authentication:** Not required

**Request body**
```json
{
  "name": "Rahim Uddin",
  "email": "rahim@example.com",
  "phone": "01712345678",
  "password": "Strong@123",
  "role": "customer"
}
```

| Field | Type | Rules |
|---|---|---|
| name | string | required, 2–60 chars |
| email | string | required, valid email, unique |
| phone | string | required, valid Bangladeshi number (`01XXXXXXXXX`), unique |
| password | string | required, min 8 chars, at least one letter and one number |
| role | string | `customer`, `owner` or `rider` (`admin` not allowed) |

**Processing**
1. Validate body.
2. Check email and phone are not used.
3. Hash password with bcrypt.
4. Create user (`status = active`). If role is `rider`, also create an empty `rider_profiles` row.
5. Issue access + refresh tokens.

**Success – `201 Created`**
```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "user": {
      "id": "6f1c2b3a-1111-4a2b-9c3d-0a1b2c3d4e5f",
      "name": "Rahim Uddin",
      "email": "rahim@example.com",
      "phone": "01712345678",
      "role": "customer"
    },
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "eyJhbGciOi..."
  }
}
```

**Errors**

| Status | Case | Response |
|---|---|---|
| 400 | Validation failed | `{ "success": false, "message": "Validation error", "errors": [{ "field": "password", "message": "Password must be at least 8 characters" }] }` |
| 403 | Role `admin` requested | `{ "success": false, "message": "This role cannot be registered" }` |
| 409 | Email already used | `{ "success": false, "message": "Email already registered" }` |
| 409 | Phone already used | `{ "success": false, "message": "Phone already registered" }` |
| 500 | Server error | `{ "success": false, "message": "Internal server error" }` |

---

### 9.2 `POST /api/v1/orders`

**Authentication:** Required – `Authorization: Bearer <accessToken>`, role `customer`

**Request body**
```json
{
  "cartId": "c1a2b3c4-2222-4d5e-8f90-a1b2c3d4e5f6",
  "addressId": "a9b8c7d6-3333-4e5f-9a0b-1c2d3e4f5a6b",
  "paymentMethod": "cod",
  "couponCode": "WELCOME20"
}
```

| Field | Type | Rules |
|---|---|---|
| cartId | uuid | required; must belong to the logged-in user; must contain at least one item |
| addressId | uuid | required; must belong to the logged-in user |
| paymentMethod | string | required; `cod`, `bkash` or `card` |
| couponCode | string | optional; must be active, not expired, usage limit not reached |

**Processing (inside one DB transaction)**
1. Load cart + items; verify ownership and non-empty.
2. Verify address ownership.
3. Verify restaurant is approved and open; verify each item exists and `is_available = true`.
4. Validate coupon.
5. Calculate subtotal, delivery fee, discount, total (Section 6.7).
6. Insert `orders` (status `PLACED`), `order_items` (price snapshot), `payments` (status `pending`).
7. Increment coupon usage; delete cart items.
8. After commit: emit `order:new` to the restaurant owner.

**Success – `201 Created`**
```json
{
  "success": true,
  "message": "Order placed successfully",
  "data": {
    "orderId": "o7d6e5f4-4444-4a1b-8c2d-3e4f5a6b7c8d",
    "status": "PLACED",
    "restaurant": { "id": "r1...", "name": "Kacchi Bhai" },
    "items": [
      { "menuItemId": "m1...", "name": "Kacchi Biryani", "quantity": 2, "unitPrice": 350.00 }
    ],
    "subtotal": 700.00,
    "deliveryFee": 50.00,
    "discount": 140.00,
    "total": 610.00,
    "payment": { "method": "cod", "status": "pending" },
    "placedAt": "2026-12-05T14:30:00Z"
  }
}
```

**Errors**

| Status | Case | Response |
|---|---|---|
| 400 | Validation failed | `{ "success": false, "message": "Validation error", "errors": [...] }` |
| 400 | Cart is empty | `{ "success": false, "message": "Cart is empty" }` |
| 401 | Missing / invalid / expired token | `{ "success": false, "message": "Unauthorized" }` |
| 403 | Role is not customer | `{ "success": false, "message": "Access denied" }` |
| 404 | Cart or address not found / not owned | `{ "success": false, "message": "Address not found" }` |
| 409 | Restaurant closed | `{ "success": false, "message": "Restaurant is currently closed" }` |
| 409 | Item unavailable | `{ "success": false, "message": "Kacchi Biryani is currently unavailable" }` |
| 422 | Invalid / expired / exhausted coupon | `{ "success": false, "message": "Coupon is invalid or expired" }` |
| 500 | Server error | `{ "success": false, "message": "Internal server error" }` |

---

### 9.3 `PATCH /api/v1/deliveries/:id/status`

**Authentication:** Required, role `rider` (only the rider assigned to this delivery)

**Path parameter:** `id` – delivery ID (uuid)

**Request body**
```json
{ "status": "picked_up" }
```

| Field | Rules |
|---|---|
| status | required; `picked_up` or `delivered` |

**Allowed transitions**

| From | To | Side effects |
|---|---|---|
| assigned | picked_up | order → `PICKED_UP`; notify customer |
| picked_up | delivered | order → `DELIVERED`; set `delivered_at`; COD payment → `paid`; rider `is_available = true`; notify customer & restaurant |

**Success – `200 OK`**
```json
{
  "success": true,
  "message": "Delivery status updated",
  "data": {
    "deliveryId": "d1a2b3c4-5555-4b6c-9d0e-1f2a3b4c5d6e",
    "orderId": "o7d6e5f4-4444-4a1b-8c2d-3e4f5a6b7c8d",
    "status": "picked_up",
    "updatedAt": "2026-12-05T14:45:00Z"
  }
}
```

**Errors**

| Status | Case | Response |
|---|---|---|
| 400 | Invalid status value | `{ "success": false, "message": "Invalid status" }` |
| 401 | Missing / invalid token | `{ "success": false, "message": "Unauthorized" }` |
| 403 | Not a rider, or delivery belongs to another rider | `{ "success": false, "message": "You are not assigned to this delivery" }` |
| 404 | Delivery not found | `{ "success": false, "message": "Delivery not found" }` |
| 409 | Illegal transition | `{ "success": false, "message": "Cannot move from assigned to delivered" }` |
| 500 | Server error | `{ "success": false, "message": "Internal server error" }` |

---

## 10. Business Rules & Edge Cases

| # | Rule / Edge case | Handling |
|---|---|---|
| 1 | Cart contains items of one restaurant only | Adding from another restaurant → `409`; client may confirm and clear cart |
| 2 | Client must never send prices | Server reads current price from DB |
| 3 | Menu price changes after ordering | `order_items.unit_price` snapshot keeps old orders correct |
| 4 | Item becomes unavailable between cart and order | Order placement re-checks availability → `409` |
| 5 | Two riders accept the same order simultaneously | Delivery has `order_id` UNIQUE; use transaction / conditional update; second rider gets `409 Order already assigned` |
| 6 | Two orders use the last coupon use | Increment `used_count` atomically with a conditional update inside the order transaction |
| 7 | Customer cancels | Allowed only while status is `PLACED`; paid online payments become `refunded` |
| 8 | Restaurant rejects | Status `REJECTED`; online payment refunded |
| 9 | Review rules | Only order owner, only if `DELIVERED`, only once (UNIQUE `order_id`) |
| 10 | Rating average | Recalculated after each review (`AVG(rating)` for the restaurant) |
| 11 | Soft delete | Deleted restaurants/menu items hidden from browse but kept for order history |
| 12 | Blocked user | Login rejected; existing access tokens rejected by auth middleware status check |
| 13 | Payment callback arrives twice | Idempotent: ignore if payment already `paid` |
| 14 | Order total never negative | `max(0, subtotal + fee − discount)` |
| 15 | Restaurant not open / outside opening hours | Order rejected with `409` |
| 16 | Rider with no availability | Not shown for dispatch notifications |
| 17 | Admin self-registration | Blocked at register endpoint |

---

## 11. Error Handling Standard

### 11.1 Response Envelope
```json
// success
{ "success": true, "message": "…", "data": { } }

// paginated success
{ "success": true, "data": [ ], "meta": { "page": 1, "limit": 20, "total": 134 } }

// error
{ "success": false, "message": "…", "errors": [ { "field": "email", "message": "…" } ] }
```

### 11.2 HTTP Status Codes

| Code | Meaning | Used for |
|---|---|---|
| 200 | OK | Successful read / update |
| 201 | Created | Successful create |
| 400 | Bad Request | Validation error, malformed input |
| 401 | Unauthorized | Missing / invalid / expired token |
| 403 | Forbidden | Wrong role or not the resource owner |
| 404 | Not Found | Resource does not exist |
| 409 | Conflict | Duplicate, illegal state transition, unavailable item |
| 422 | Unprocessable | Business validation failed (coupon) |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Server Error | Unexpected failure (details only in logs) |

### 11.3 Implementation
- Custom `ApiError(statusCode, message, errors?)` class.
- `asyncHandler` wrapper to forward promise errors.
- One central error-handling middleware formats all errors; hides stack traces in production.

---

## 12. Security Design

| Area | Measure |
|---|---|
| Passwords | bcrypt hashing; minimum strength rules; never logged or returned |
| Tokens | Access token 15 min, refresh token 7 days; refresh tokens stored in Redis and rotated; logout deletes them |
| Authorization | RBAC middleware + resource ownership checks in services |
| Input | Joi/Zod validation on body, params, query; ORM parameterized queries prevent SQL injection |
| HTTP hardening | Helmet headers, CORS whitelist, request size limit |
| Abuse protection | `express-rate-limit` (stricter on `/auth/*`), Redis store |
| Data exposure | Response DTOs never include `password_hash`; use select lists |
| Secrets | Only in environment variables, never committed |
| Payments | Verify gateway signatures; idempotent callbacks; never store card numbers |
| Logging | No sensitive data in logs; request ID for tracing |
| Transport | HTTPS only in production |
| Dependencies | `npm audit`, lockfile committed |

---

## 13. Project Setup

### 13.1 Tech Stack

| Concern | Choice |
|---|---|
| Runtime / Framework | Node.js (LTS) + Express.js |
| Database | PostgreSQL |
| ORM | Prisma |
| Cache / Rate limit / Token store | Redis |
| Authentication | JWT + bcrypt |
| Validation | Joi or Zod |
| Real-time | Socket.IO |
| File upload | Multer + Cloudinary / S3 |
| Payment | bKash / SSLCommerz / Stripe via adapter |
| API docs | Swagger (OpenAPI 3) |
| Logging | Winston + Morgan |
| Testing | Jest + Supertest |
| Code quality | ESLint + Prettier + Husky |
| DevOps | Docker, docker-compose, GitHub Actions |

### 13.2 Environment Variables (`.env.example`)

```
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://user:password@localhost:5432/foodnest
REDIS_URL=redis://localhost:6379
JWT_ACCESS_SECRET=change_me
JWT_REFRESH_SECRET=change_me_too
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d
BCRYPT_SALT_ROUNDS=10
CORS_ORIGIN=http://localhost:3000
DELIVERY_FEE=50
CLOUDINARY_URL=
PAYMENT_GATEWAY_KEY=
PAYMENT_GATEWAY_SECRET=
```

### 13.3 Folder Structure

```
foodnest-backend/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.js
├── src/
│   ├── app.js                  # express app, middleware, routes
│   ├── server.js               # http server + socket.io bootstrap
│   ├── config/                 # env.js, db.js, redis.js, swagger.js
│   ├── routes/                 # index.js, auth.routes.js, orders.routes.js, ...
│   ├── middlewares/            # auth.js, role.js, validate.js, rateLimit.js, errorHandler.js
│   ├── controllers/            # auth.controller.js, order.controller.js, ...
│   ├── services/               # auth.service.js, order.service.js, payment.service.js, ...
│   ├── repositories/           # user.repo.js, order.repo.js, ...
│   ├── validators/             # auth.schema.js, order.schema.js, ...
│   ├── sockets/                # index.js, order.socket.js
│   ├── utils/                  # ApiError.js, asyncHandler.js, jwt.js, pricing.js
│   └── constants/              # roles.js, orderStatus.js
├── tests/
│   ├── unit/
│   └── integration/
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── .eslintrc.json
└── package.json
```

---

## 14. Prisma Schema

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

enum UserRole       { customer owner rider admin }
enum UserStatus     { active blocked }
enum OrderStatus    { PLACED ACCEPTED PREPARING READY_FOR_PICKUP PICKED_UP DELIVERED CANCELLED REJECTED }
enum PaymentMethod  { cod bkash card }
enum PaymentStatus  { pending paid failed refunded }
enum DeliveryStatus { assigned picked_up delivered }
enum DiscountType   { percentage fixed }

model User {
  id           String     @id @default(uuid())
  name         String     @db.VarChar(60)
  email        String     @unique
  phone        String     @unique
  passwordHash String     @map("password_hash")
  role         UserRole   @default(customer)
  status       UserStatus @default(active)
  createdAt    DateTime   @default(now()) @map("created_at")

  addresses     Address[]
  riderProfile  RiderProfile?
  restaurants   Restaurant[]
  cart          Cart?
  orders        Order[]
  deliveries    Delivery[]
  reviews       Review[]
  @@map("users")
}

model Address {
  id          String  @id @default(uuid())
  userId      String  @map("user_id")
  label       String?
  addressLine String  @map("address_line")
  lat         Decimal? @db.Decimal(9, 6)
  lng         Decimal? @db.Decimal(9, 6)
  isDefault   Boolean @default(false) @map("is_default")

  user   User    @relation(fields: [userId], references: [id])
  orders Order[]
  @@map("addresses")
}

model RiderProfile {
  id           String   @id @default(uuid())
  userId       String   @unique @map("user_id")
  vehicleType  String?  @map("vehicle_type")
  isAvailable  Boolean  @default(false) @map("is_available")
  currentLat   Decimal? @db.Decimal(9, 6) @map("current_lat")
  currentLng   Decimal? @db.Decimal(9, 6) @map("current_lng")

  user User @relation(fields: [userId], references: [id])
  @@map("rider_profiles")
}

model Restaurant {
  id          String    @id @default(uuid())
  ownerId     String    @map("owner_id")
  name        String
  description String?
  address     String
  lat         Decimal?  @db.Decimal(9, 6)
  lng         Decimal?  @db.Decimal(9, 6)
  openingTime DateTime? @db.Time @map("opening_time")
  closingTime DateTime? @db.Time @map("closing_time")
  isOpen      Boolean   @default(true) @map("is_open")
  ratingAvg   Decimal   @default(0) @db.Decimal(2, 1) @map("rating_avg")
  deletedAt   DateTime? @map("deleted_at")
  // Optional extension for admin approval flow:
  isApproved  Boolean   @default(false) @map("is_approved")

  owner     User       @relation(fields: [ownerId], references: [id])
  menuItems MenuItem[]
  carts     Cart[]
  orders    Order[]
  reviews   Review[]
  @@index([lat, lng])
  @@index([ownerId])
  @@map("restaurants")
}

model Category {
  id        String     @id @default(uuid())
  name      String     @unique
  menuItems MenuItem[]
  @@map("categories")
}

model MenuItem {
  id           String    @id @default(uuid())
  restaurantId String    @map("restaurant_id")
  categoryId   String    @map("category_id")
  name         String
  description  String?
  price        Decimal   @db.Decimal(10, 2)
  isAvailable  Boolean   @default(true) @map("is_available")
  imageUrl     String?   @map("image_url")
  deletedAt    DateTime? @map("deleted_at")

  restaurant Restaurant  @relation(fields: [restaurantId], references: [id])
  category   Category    @relation(fields: [categoryId], references: [id])
  cartItems  CartItem[]
  orderItems OrderItem[]
  @@index([restaurantId])
  @@index([categoryId])
  @@map("menu_items")
}

model Cart {
  id           String   @id @default(uuid())
  customerId   String   @unique @map("customer_id")
  restaurantId String?  @map("restaurant_id")
  updatedAt    DateTime @updatedAt @map("updated_at")

  customer   User        @relation(fields: [customerId], references: [id])
  restaurant Restaurant? @relation(fields: [restaurantId], references: [id])
  items      CartItem[]
  @@map("carts")
}

model CartItem {
  id         String @id @default(uuid())
  cartId     String @map("cart_id")
  menuItemId String @map("menu_item_id")
  quantity   Int    @default(1)

  cart     Cart     @relation(fields: [cartId], references: [id], onDelete: Cascade)
  menuItem MenuItem @relation(fields: [menuItemId], references: [id])
  @@unique([cartId, menuItemId])
  @@map("cart_items")
}

model Coupon {
  id            String       @id @default(uuid())
  code          String       @unique
  discountType  DiscountType @map("discount_type")
  discountValue Decimal      @db.Decimal(10, 2) @map("discount_value")
  expiresAt     DateTime?    @map("expires_at")
  usageLimit    Int?         @map("usage_limit")
  // Optional extension to enforce usage limit:
  usedCount     Int          @default(0) @map("used_count")

  orders Order[]
  @@map("coupons")
}

model Order {
  id           String      @id @default(uuid())
  customerId   String      @map("customer_id")
  restaurantId String      @map("restaurant_id")
  addressId    String      @map("address_id")
  couponId     String?     @map("coupon_id")
  status       OrderStatus @default(PLACED)
  subtotal     Decimal     @db.Decimal(10, 2)
  deliveryFee  Decimal     @default(0) @db.Decimal(10, 2) @map("delivery_fee")
  discount     Decimal     @default(0) @db.Decimal(10, 2)
  total        Decimal     @db.Decimal(10, 2)
  placedAt     DateTime    @default(now()) @map("placed_at")

  customer   User       @relation(fields: [customerId], references: [id])
  restaurant Restaurant @relation(fields: [restaurantId], references: [id])
  address    Address    @relation(fields: [addressId], references: [id])
  coupon     Coupon?    @relation(fields: [couponId], references: [id])
  items      OrderItem[]
  payment    Payment?
  delivery   Delivery?
  review     Review?
  @@index([customerId, status])
  @@index([restaurantId, status])
  @@map("orders")
}

model OrderItem {
  id         String  @id @default(uuid())
  orderId    String  @map("order_id")
  menuItemId String  @map("menu_item_id")
  quantity   Int
  unitPrice  Decimal @db.Decimal(10, 2) @map("unit_price")

  order    Order    @relation(fields: [orderId], references: [id])
  menuItem MenuItem @relation(fields: [menuItemId], references: [id])
  @@map("order_items")
}

model Payment {
  id            String        @id @default(uuid())
  orderId       String        @unique @map("order_id")
  method        PaymentMethod
  status        PaymentStatus @default(pending)
  amount        Decimal       @db.Decimal(10, 2)
  transactionId String?       @map("transaction_id")

  order Order @relation(fields: [orderId], references: [id])
  @@map("payments")
}

model Delivery {
  id          String         @id @default(uuid())
  orderId     String         @unique @map("order_id")
  riderId     String         @map("rider_id")
  status      DeliveryStatus @default(assigned)
  assignedAt  DateTime       @default(now()) @map("assigned_at")
  deliveredAt DateTime?      @map("delivered_at")

  order Order @relation(fields: [orderId], references: [id])
  rider User  @relation(fields: [riderId], references: [id])
  @@index([riderId])
  @@map("deliveries")
}

model Review {
  id           String   @id @default(uuid())
  orderId      String   @unique @map("order_id")
  customerId   String   @map("customer_id")
  restaurantId String   @map("restaurant_id")
  rating       Int
  comment      String?
  createdAt    DateTime @default(now()) @map("created_at")

  order      Order      @relation(fields: [orderId], references: [id])
  customer   User       @relation(fields: [customerId], references: [id])
  restaurant Restaurant @relation(fields: [restaurantId], references: [id])
  @@index([restaurantId])
  @@map("reviews")
}
```

> `isApproved` (restaurants) and `usedCount` (coupons) are small optional additions that support the approval flow and the coupon usage limit. They are not in the base ERD image; add them to the ERD if you keep them.
> The rating range (1–5) is enforced in the validator and with a DB `CHECK` constraint added in the migration SQL.

---

## 15. Implementation Roadmap

| Phase | Work | Deliverable / Definition of done |
|---|---|---|
| **1. Setup** | Init repo, install dependencies, ESLint/Prettier, folder structure, `.env`, Docker Compose (Postgres + Redis), health endpoint | `GET /health` returns OK; app runs via Docker |
| **2. Database** | Prisma schema, first migration, seed (admin, categories, sample restaurants/menu) | `prisma migrate dev` and `prisma db seed` run cleanly |
| **3. Auth** | Register, login, refresh, logout, `/users/me`, auth + role middleware, error handler, validators | All auth tests pass; protected route rejects bad tokens |
| **4. Catalog** | Categories, restaurants CRUD, menu CRUD, browse/search with pagination, Redis caching | Owner can build a menu; customer can search and browse |
| **5. Cart & Address** | Address APIs, cart APIs with one-restaurant rule | Cart totals correct; conflict handled |
| **6. Orders** | Place order (transaction), pricing util, coupon validation, order list/detail, status transitions | Order saved atomically; invalid transitions blocked |
| **7. Payment & Delivery** | Payment adapter (COD + mock online), rider availability, available deliveries, accept (race-safe), status update | Full flow PLACED → DELIVERED works end to end |
| **8. Reviews, Coupons, Admin** | Reviews + rating recalculation, coupon APIs, admin endpoints | Review rules enforced; admin can block users and approve restaurants |
| **9. Real-time** | Socket.IO auth, events for orders and deliveries | Customer sees live status; restaurant gets new-order event |
| **10. Quality** | Swagger docs, unit + integration tests, rate limiting, logging | Coverage on services; Swagger UI lists all APIs |
| **11. Deploy** | Dockerfile, CI pipeline, deploy to a cloud host, environment config | Public API URL working with HTTPS |

---

## 16. Testing Strategy

| Level | What | Tools |
|---|---|---|
| Unit | Pricing util, status transition checks, coupon logic, services with mocked repositories | Jest |
| Integration | API endpoints against a test database (register → login → browse → cart → order → deliver → review) | Jest + Supertest + test DB |
| Concurrency | Two riders accepting the same order; last coupon use | Integration test with parallel requests |
| Security | Wrong role, other user's resource, expired/blocked tokens | Integration tests |
| Manual / exploratory | Complete flows through Swagger UI or Postman collection | Swagger, Postman |

**Key test scenarios**
- Place order with empty cart → `400`
- Place order with unavailable item → `409`
- Customer cancels after `ACCEPTED` → rejected
- Rider tries to deliver an order assigned to another rider → `403`
- Review before delivery → rejected; second review for same order → rejected
- Blocked user cannot use old token

---

## 17. Deployment Plan

| Item | Plan |
|---|---|
| Containers | Dockerfile for the API; `docker-compose` for local Postgres + Redis |
| Environments | `development`, `staging`, `production` with separate env files and databases |
| CI/CD | GitHub Actions: install → lint → test → build image → deploy |
| Hosting | Any VPS / cloud container service; managed PostgreSQL and Redis recommended |
| Reverse proxy | Nginx with HTTPS (Let's Encrypt) and WebSocket support |
| Migrations | `prisma migrate deploy` during release |
| Backups | Daily automated PostgreSQL backups |
| Monitoring | Health check, structured logs, error alerts |

---

## 18. Future Scope

- Distance-based delivery fee and ETA estimation
- Automatic rider assignment (nearest available rider)
- Order scheduling (pre-order)
- Menu item variants and add-ons (size, toppings)
- Push notifications / SMS / email
- Restaurant analytics dashboard and admin reports
- Loyalty points and referral coupons
- Multi-restaurant carts and split payments
- Rider earnings and payout module
- Full-text search (Elasticsearch / PostgreSQL FTS)

---

## 19. Final PDF Submission Checklist

The assessment requires **one PDF** with these 7 parts. Suggested mapping from this document:

| # | PDF section | Take from |
|---|---|---|
| 1 | Project Overview | Section 1 |
| 2 | Core Features & User Roles | Sections 2 and 3 (summary tables) |
| 3 | SDA Workflow | Section 5 (diagram + step explanations) |
| 4 | ERD | Section 6 (diagram + entities + relationships) |
| 5 | Backend Architecture | Section 7 |
| 6 | API List (minimum 10) | Section 8 |
| 7 | Detailed Design of 3 APIs | Section 9 |

**Before submitting, verify:**

- [ ] Project name, target users, main purpose are stated
- [ ] 5–8 core features listed (8 here)
- [ ] Roles listed
- [ ] SDA diagram created in Draw.io / Excalidraw / dbdiagram.io and shows Client, API/Backend, layers, Database, request/response flow
- [ ] Each important step of the SDA flow is explained briefly
- [ ] ERD created in Draw.io / Excalidraw / dbdiagram.io with ≥ 6 entities, PK, FK, relationships and key fields
- [ ] 1:1, 1:N and M:N relationships are visible
- [ ] Architecture shows Client → API → Route → Controller → Service → Repository/ORM → Database with each layer's responsibility
- [ ] ≥ 10 APIs listed with Method, Endpoint, Purpose, Auth
- [ ] 3 APIs detailed with request, auth, success response and error responses
- [ ] Everything is in **one PDF**
- [ ] No frontend or backend code included (not required)
