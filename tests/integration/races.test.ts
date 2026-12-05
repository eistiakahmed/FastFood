import request from 'supertest';
import app from '../../src/app';
import { prisma, disconnectDatabase } from '../../src/config/db';
import { disconnectRedis } from '../../src/config/redis';
import { mockPaymentAdapter } from '../../src/services/payment.adapter';
import {
  SEED,
  addItemToCart,
  advanceToReadyForPickup,
  authHeader,
  createAddress,
  loginSeeded,
  placeOrder,
  registerAvailableRider,
  registerUser,
} from './helpers';

afterAll(async () => {
  await Promise.allSettled([disconnectDatabase(), disconnectRedis()]);
});

describe('Concurrency race conditions (real Postgres + Redis)', () => {
  test('two concurrent placements of the same cart create exactly one order', async () => {
    const customer = await registerUser('customer');
    const addressId = await createAddress(customer.token);
    const cartId = await addItemToCart(customer.token, SEED.kacchiItemId, 1);

    const [r1, r2] = await Promise.all([
      placeOrder(customer.token, cartId, addressId, 'cod'),
      placeOrder(customer.token, cartId, addressId, 'cod'),
    ]);

    const codes = [r1.status, r2.status].sort();
    expect(codes).toEqual([201, 400]);
    const loser = r1.status === 400 ? r1 : r2;
    expect(loser.body.message).toBe('Cart is empty');

    const list = await request(app).get('/api/v1/orders').set(authHeader(customer.token));
    expect(list.status).toBe(200);
    expect(list.body.meta.total).toBe(1);
  });

  test('two concurrent payment confirms charge the gateway exactly once', async () => {
    const customer = await registerUser('customer');
    const addressId = await createAddress(customer.token);
    const cartId = await addItemToCart(customer.token, SEED.kacchiItemId, 1);
    const orderRes = await placeOrder(customer.token, cartId, addressId, 'bkash');
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.orderId;

    const chargeSpy = jest.spyOn(mockPaymentAdapter, 'confirmCharge');

    const [r1, r2] = await Promise.all([
      request(app).post(`/api/v1/orders/${orderId}/payment`).set(authHeader(customer.token)).send({}),
      request(app).post(`/api/v1/orders/${orderId}/payment`).set(authHeader(customer.token)).send({}),
    ]);

    expect(chargeSpy).toHaveBeenCalledTimes(1);
    const codes = [r1.status, r2.status].sort();
    expect(codes[0]).toBe(200);
    expect(codes.every((c) => c === 200 || c === 409)).toBe(true);

    const payment = await prisma.payment.findUnique({ where: { orderId } });
    expect(payment?.status).toBe('paid');
    expect(payment?.transactionId).toBeTruthy();
    chargeSpy.mockRestore();
  });

  test('a single rider cannot accept two orders concurrently', async () => {
    const ownerToken = await loginSeeded(SEED.ownerEmail);
    const rider = await registerAvailableRider();

    const orderIds: string[] = [];
    for (const itemId of [SEED.kacchiItemId, SEED.burgerItemId]) {
      const customer = await registerUser('customer');
      const addressId = await createAddress(customer.token);
      const cartId = await addItemToCart(customer.token, itemId, 1);
      const orderRes = await placeOrder(customer.token, cartId, addressId, 'cod');
      expect(orderRes.status).toBe(201);
      await advanceToReadyForPickup(ownerToken, orderRes.body.data.orderId);
      orderIds.push(orderRes.body.data.orderId);
    }

    const [r1, r2] = await Promise.all([
      request(app).post(`/api/v1/deliveries/${orderIds[0]}/accept`).set(authHeader(rider.token)),
      request(app).post(`/api/v1/deliveries/${orderIds[1]}/accept`).set(authHeader(rider.token)),
    ]);

    const codes = [r1.status, r2.status].sort();
    expect(codes).toEqual([201, 409]);
    const loser = r1.status === 409 ? r1 : r2;
    expect(loser.body.message).toBe('Rider must be available to accept a delivery');

    const assigned = await prisma.delivery.count({ where: { riderId: rider.userId } });
    expect(assigned).toBe(1);
  });

  test('two different riders cannot accept the same order', async () => {
    const ownerToken = await loginSeeded(SEED.ownerEmail);
    const customer = await registerUser('customer');
    const addressId = await createAddress(customer.token);
    const cartId = await addItemToCart(customer.token, SEED.kacchiItemId, 1);
    const orderRes = await placeOrder(customer.token, cartId, addressId, 'cod');
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.orderId;
    await advanceToReadyForPickup(ownerToken, orderId);

    const riderA = await registerAvailableRider();
    const riderB = await registerAvailableRider();

    const [r1, r2] = await Promise.all([
      request(app).post(`/api/v1/deliveries/${orderId}/accept`).set(authHeader(riderA.token)),
      request(app).post(`/api/v1/deliveries/${orderId}/accept`).set(authHeader(riderB.token)),
    ]);

    const codes = [r1.status, r2.status].sort();
    expect(codes).toEqual([201, 409]);
    const loser = r1.status === 409 ? r1 : r2;
    expect(loser.body.message).toBe('Order already assigned');

    const deliveries = await prisma.delivery.count({ where: { orderId } });
    expect(deliveries).toBe(1);
  });
});
