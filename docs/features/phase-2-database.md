# Phase 2: Database Schema, Migrations & Seed Specification

## Scope
Implements the full PostgreSQL relational schema via Prisma ORM (organized in `prisma/schema/`) and an idempotent seed script:
- Schema modules: `base.prisma`, `enums.prisma`, `user.prisma`, `restaurant.prisma`, `order.prisma`
- 7 Enums: `UserRole`, `UserStatus`, `OrderStatus`, `PaymentMethod`, `PaymentStatus`, `DeliveryStatus`, `DiscountType`
- 14 Models: `User`, `Address`, `RiderProfile`, `Restaurant`, `Category`, `MenuItem`, `Cart`, `CartItem`, `Coupon`, `Order`, `OrderItem`, `Payment`, `Delivery`, `Review`
- Includes `Restaurant.isApproved` and `Coupon.usedCount` for admin approval and atomic coupon limit enforcement
- Database-level `CHECK` constraints in migration SQL:
  - `reviews.rating BETWEEN 1 AND 5`
  - `menu_items.price > 0`
  - `cart_items.quantity >= 1`
  - `order_items.quantity >= 1`
  - `orders.total >= 0`
  - `coupons.used_count >= 0`
- Local Docker Compose isolation on ports `5433` (PostgreSQL) and `6380` (Redis) to avoid host port conflicts.

## Seed Data (`prisma/seed.ts`)
Idempotent (`upsert`) seed creating:
- Users: Admin (`admin@foodnest.example`), Owner (`owner@foodnest.example`), Customer (`customer@foodnest.example` + default `Address`), Rider (`rider@foodnest.example` + `RiderProfile`)
- Categories: `Biryani`, `Burgers`, `Pizza`, `Drinks`
- Approved & Open Restaurants: `Kacchi Bhai`, `Burger Lab` with sample `MenuItem`s
- Coupon: `WELCOME20` (20% discount)
