import request from 'supertest';
import app from '../../src/app';

export const SEED = {
  ownerEmail: 'owner@foodnest.example',
  riderEmail: 'rider@foodnest.example',
  customerEmail: 'customer@foodnest.example',
  password: 'FoodNest@123',
  kacchiItemId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  burgerItemId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
};

let counter = 0;

function uniquePhone(): string {
  counter += 1;
  const digits = ((Date.now() % 1_000_000_000) ^ (counter * 7919)) % 1_000_000_000;
  return `01${String(digits).padStart(9, '0')}`;
}

function uniqueEmail(prefix: string): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}@test.example`;
}

export interface RegisteredUser {
  token: string;
  userId: string;
}

export async function registerUser(role: 'customer' | 'owner' | 'rider'): Promise<RegisteredUser> {
  const res = await request(app).post('/api/v1/auth/register').send({
    name: 'Integration User',
    email: uniqueEmail(role),
    phone: uniquePhone(),
    password: 'Strong@123',
    role,
  });
  expect(res.status).toBe(201);
  return { token: res.body.data.accessToken, userId: res.body.data.user.id };
}

export async function loginSeeded(email: string): Promise<string> {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password: SEED.password });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

export function authHeader(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export async function createAddress(token: string): Promise<string> {
  const res = await request(app)
    .post('/api/v1/addresses')
    .set(authHeader(token))
    .send({ addressLine: 'Integration test address, Road 5, Dhanmondi, Dhaka', isDefault: true });
  expect(res.status).toBe(201);
  return res.body.data.id;
}

export async function addItemToCart(token: string, menuItemId: string, quantity = 1): Promise<string> {
  const res = await request(app)
    .post('/api/v1/cart/items')
    .set(authHeader(token))
    .send({ menuItemId, quantity });
  expect(res.status).toBe(201);
  expect(res.body.data.id).toBeTruthy();
  return res.body.data.id;
}

export function placeOrder(
  token: string,
  cartId: string,
  addressId: string,
  paymentMethod: 'cod' | 'bkash' | 'card',
  couponCode?: string
) {
  return request(app)
    .post('/api/v1/orders')
    .set(authHeader(token))
    .send({ cartId, addressId, paymentMethod, ...(couponCode ? { couponCode } : {}) });
}

/** Owner walks an order PLACED -> ACCEPTED -> PREPARING -> READY_FOR_PICKUP. */
export async function advanceToReadyForPickup(ownerToken: string, orderId: string): Promise<void> {
  for (const status of ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP']) {
    const res = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set(authHeader(ownerToken))
      .send({ status });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(status);
  }
}

/** Registers a rider, creates their availability profile, returns credentials. */
export async function registerAvailableRider(): Promise<RegisteredUser> {
  const rider = await registerUser('rider');
  const res = await request(app)
    .patch('/api/v1/riders/me/availability')
    .set(authHeader(rider.token))
    .send({ isAvailable: true, vehicleType: 'bike' });
  expect(res.status).toBe(200);
  return rider;
}
