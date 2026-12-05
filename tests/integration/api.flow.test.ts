import request from 'supertest';
import { DeliveryStatus, OrderStatus, PaymentStatus } from '@prisma/client';
import app from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/db';
import { disconnectRedis } from '../../src/config/redis';
import {
  SEED,
  registerUser,
  registerAvailableRider,
  createAddress,
  addItemToCart,
  placeOrder,
  loginSeeded,
  advanceToReadyForPickup,
} from './helpers';

const KACCHI_RESTAURANT_ID = '11111111-1111-4111-8111-111111111111';
const KACCHI_BIRYANI_ID = SEED.kacchiItemId;

afterAll(async () => {
  await Promise.allSettled([disconnectDatabase(), disconnectRedis()]);
});

describe('Golden path: register → order → pay → deliver → review', () => {
  test('full journey with real Postgres + Redis', async () => {
    // --- admin creates a fresh coupon (unique per run) ---
    const adminToken = await loginSeeded('admin@foodnest.example');
    const couponCode = `E2E${Date.now().toString(36).toUpperCase()}`;
    const couponRes = await request(app)
      .post('/api/v1/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: couponCode, discountType: 'percentage', discountValue: 20, usageLimit: 10 });
    expect(couponRes.status).toBe(201);

    // --- customer registers, sets an address, browses the catalog ---
    const { token: customerToken } = await registerUser('customer');
    const auth = { Authorization: `Bearer ${customerToken}` };

    const addressId = await createAddress(customerToken);

    const restaurants = await request(app).get('/api/v1/restaurants').set(auth);
    expect(restaurants.status).toBe(200);
    expect(restaurants.body.data.map((r: { name: string }) => r.name)).toContain('Kacchi Bhai');

    const menu = await request(app).get(`/api/v1/restaurants/${KACCHI_RESTAURANT_ID}/menu`).set(auth);
    expect(menu.status).toBe(200);

    // --- cart: 2 × Kacchi Biryani (350 each → subtotal 700) ---
    const cartId = await addItemToCart(customerToken, KACCHI_BIRYANI_ID, 2);

    // --- coupon preview: 20% of 700 = 140 ---
    const preview = await request(app)
      .post('/api/v1/coupons/validate')
      .set(auth)
      .send({ code: couponCode });
    expect(preview.status).toBe(200);
    expect(Number(preview.body.data.discount)).toBe(140);

    // --- place the order (server recomputes every price) ---
    const orderRes = await placeOrder(customerToken, cartId, addressId, 'bkash', couponCode);
    expect(orderRes.status).toBe(201);
    const order = orderRes.body.data;
    expect(order.status).toBe(OrderStatus.PLACED);
    expect(Number(order.subtotal)).toBe(700);
    expect(Number(order.deliveryFee)).toBe(50);
    expect(Number(order.discount)).toBe(140);
    expect(Number(order.total)).toBe(610);
    expect(order.payment.status).toBe(PaymentStatus.pending);

    // --- pay online (mock gateway, real claim→charge→finalize path) ---
    const payRes = await request(app)
      .post(`/api/v1/orders/${order.orderId}/payment`)
      .set(auth)
      .send({});
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.status).toBe(PaymentStatus.paid);
    expect(payRes.body.data.transactionId).toBeTruthy();

    // --- owner advances the kitchen pipeline ---
    const ownerToken = await loginSeeded(SEED.ownerEmail);
    await advanceToReadyForPickup(ownerToken, order.orderId);

    // --- rider picks it up and delivers ---
    const { token: riderToken, userId: riderId } = await registerAvailableRider();
    const riderAuth = { Authorization: `Bearer ${riderToken}` };

    const acceptRes = await request(app)
      .post(`/api/v1/deliveries/${order.orderId}/accept`)
      .set(riderAuth);
    expect(acceptRes.status).toBe(201);
    expect(acceptRes.body.data.status).toBe(DeliveryStatus.assigned);
    const deliveryId = acceptRes.body.data.id;

    const pickRes = await request(app)
      .patch(`/api/v1/deliveries/${deliveryId}/status`)
      .set(riderAuth)
      .send({ status: 'picked_up' });
    expect(pickRes.status).toBe(200);
    expect(pickRes.body.data.status).toBe(DeliveryStatus.picked_up);

    const deliverRes = await request(app)
      .patch(`/api/v1/deliveries/${deliveryId}/status`)
      .set(riderAuth)
      .send({ status: 'delivered' });
    expect(deliverRes.status).toBe(200);
    expect(deliverRes.body.data.status).toBe(DeliveryStatus.delivered);
    expect(deliverRes.body.data.deliveredAt).toBeTruthy();

    // --- customer reviews the delivered order ---
    const reviewRes = await request(app)
      .post(`/api/v1/orders/${order.orderId}/reviews`)
      .set(auth)
      .send({ rating: 5, comment: 'Excellent kacchi!' });
    expect(reviewRes.status).toBe(201);

    // --- database end-state assertions (no mocks: real rows) ---
    const [dbOrder, dbPayment, dbDelivery, dbReview, dbCoupon, riderProfile] = await Promise.all([
      prisma.order.findUnique({ where: { id: order.orderId } }),
      prisma.payment.findUnique({ where: { orderId: order.orderId } }),
      prisma.delivery.findUnique({ where: { id: deliveryId } }),
      prisma.review.findUnique({ where: { orderId: order.orderId } }),
      prisma.coupon.findUnique({ where: { code: couponCode } }),
      prisma.riderProfile.findUnique({ where: { userId: riderId } }),
    ]);

    expect(dbOrder?.status).toBe(OrderStatus.DELIVERED);
    expect(dbOrder?.total.toNumber()).toBe(610);
    expect(dbPayment?.status).toBe(PaymentStatus.paid);
    expect(dbDelivery?.deliveredAt).not.toBeNull();
    expect(dbReview?.rating).toBe(5);
    expect(dbCoupon?.usedCount).toBe(1);
    expect(riderProfile?.isAvailable).toBe(true); // freed after delivery
  });
});
