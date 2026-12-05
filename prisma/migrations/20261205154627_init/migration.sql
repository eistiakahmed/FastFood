
-- Production-grade DB CHECK constraints
ALTER TABLE "reviews" ADD CONSTRAINT "chk_reviews_rating" CHECK ("rating" >= 1 AND "rating" <= 5);
ALTER TABLE "menu_items" ADD CONSTRAINT "chk_menu_items_price" CHECK ("price" > 0);
ALTER TABLE "cart_items" ADD CONSTRAINT "chk_cart_items_quantity" CHECK ("quantity" >= 1);
ALTER TABLE "order_items" ADD CONSTRAINT "chk_order_items_quantity" CHECK ("quantity" >= 1);
ALTER TABLE "orders" ADD CONSTRAINT "chk_orders_total" CHECK ("total" >= 0);
ALTER TABLE "coupons" ADD CONSTRAINT "chk_coupons_used_count" CHECK ("used_count" >= 0);
