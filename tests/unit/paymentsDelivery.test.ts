import request from 'supertest';
import {
  DeliveryStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  UserRole,
  UserStatus,
} from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

jest.mock('../../src/config/redis', () => ({
  ensureRedisConnected: jest.fn(async () => true),
  redis: { status: 'ready', connect: jest.fn() },
  checkRedisHealth: jest.fn(async () => 'up'),
  disconnectRedis: jest.fn(),
}));

jest.mock('../../src/repositories/user.repo', () => ({
  userRepository: {
    findAuthStateById: jest.fn(),
  },
}));

jest.mock('../../src/repositories/payment.repo', () => ({
  paymentRepository: {
    findByOrderIdWithOrder: jest.fn(),
    updateStatus: jest.fn(),
  },
}));

jest.mock('../../src/repositories/delivery.repo', () => ({
  deliveryRepository: {
    findAvailableOrders: jest.fn(),
    acceptOrderTransaction: jest.fn(),
    findById: jest.fn(),
    updateStatusTransaction: jest.fn(),
  },
}));

jest.mock('../../src/repositories/rider.repo', () => ({
  riderRepository: {
    findByUserId: jest.fn(),
    updateProfile: jest.fn(),
  },
}));

import app from '../../src/app';
import { ApiError } from '../../src/utils/ApiError';
import { signAccessToken } from '../../src/utils/jwt';
import { userRepository } from '../../src/repositories/user.repo';
import { paymentRepository } from '../../src/repositories/payment.repo';
import { deliveryRepository } from '../../src/repositories/delivery.repo';
import { riderRepository } from '../../src/repositories/rider.repo';

const mockUserRepo = userRepository as jest.Mocked<typeof userRepository>;
const mockPayRepo = paymentRepository as jest.Mocked<typeof paymentRepository>;
const mockDelivRepo = deliveryRepository as jest.Mocked<typeof deliveryRepository>;
const mockRiderRepo = riderRepository as jest.Mocked<typeof riderRepository>;

const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const DELIV_ID = '22222222-2222-4222-8222-222222222222';

describe('Phase 7: Payments & Delivery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('POST /api/v1/orders/:id/payment is idempotent when already paid', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockPayRepo.findByOrderIdWithOrder.mockResolvedValue({
      id: 'pay-1',
      orderId: ORDER_ID,
      method: PaymentMethod.bkash,
      status: PaymentStatus.paid,
      amount: new Prisma.Decimal(610),
      transactionId: 'BKH_123456',
      order: { id: ORDER_ID, customerId: 'cust-1', status: OrderStatus.PLACED },
    });

    const res = await request(app)
      .post(`/api/v1/orders/${ORDER_ID}/payment`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(PaymentStatus.paid);
    expect(mockPayRepo.updateStatus).not.toHaveBeenCalled();
  });

  test('POST /api/v1/orders/:id/payment rejects COD with 400', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockPayRepo.findByOrderIdWithOrder.mockResolvedValue({
      id: 'pay-1',
      orderId: ORDER_ID,
      method: PaymentMethod.cod,
      status: PaymentStatus.pending,
      amount: new Prisma.Decimal(610),
      transactionId: null,
      order: { id: ORDER_ID, customerId: 'cust-1', status: OrderStatus.PLACED },
    });

    const res = await request(app)
      .post(`/api/v1/orders/${ORDER_ID}/payment`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(400);
  });

  test('POST /api/v1/deliveries/:orderId/accept handles race condition 409', async () => {
    const token = signAccessToken('rider-2', UserRole.rider);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'rider-2',
      role: UserRole.rider,
      status: UserStatus.active,
    });
    mockRiderRepo.findByUserId.mockResolvedValue({
      id: 'rp-2',
      userId: 'rider-2',
      vehicleType: 'bike',
      isAvailable: true,
      currentLat: null,
      currentLng: null,
    });
    mockDelivRepo.acceptOrderTransaction.mockRejectedValue(
      new ApiError(409, 'Order already assigned')
    );

    const res = await request(app)
      .post(`/api/v1/deliveries/${ORDER_ID}/accept`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Order already assigned');
  });

  test('PATCH /api/v1/deliveries/:id/status blocks other rider (403) and illegal transition (409)', async () => {
    const otherRiderToken = signAccessToken('rider-2', UserRole.rider);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'rider-2',
      role: UserRole.rider,
      status: UserStatus.active,
    });
    mockDelivRepo.findById.mockResolvedValue({
      id: DELIV_ID,
      orderId: ORDER_ID,
      riderId: 'rider-1',
      status: DeliveryStatus.assigned,
      assignedAt: new Date(),
      deliveredAt: null,
      order: {
        id: ORDER_ID,
        status: OrderStatus.READY_FOR_PICKUP,
        customerId: 'cust-1',
        restaurant: { ownerId: 'owner-1' },
      },
    });

    const forbidden = await request(app)
      .patch(`/api/v1/deliveries/${DELIV_ID}/status`)
      .set('Authorization', `Bearer ${otherRiderToken}`)
      .send({ status: 'picked_up' });
    expect(forbidden.status).toBe(403);

    const assignedRiderToken = signAccessToken('rider-1', UserRole.rider);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'rider-1',
      role: UserRole.rider,
      status: UserStatus.active,
    });

    const illegal = await request(app)
      .patch(`/api/v1/deliveries/${DELIV_ID}/status`)
      .set('Authorization', `Bearer ${assignedRiderToken}`)
      .send({ status: 'delivered' });
    expect(illegal.status).toBe(409);
    expect(illegal.body.message).toBe('Cannot move from assigned to delivered');
  });

  test('PATCH /api/v1/riders/me/availability updates rider profile', async () => {
    const token = signAccessToken('rider-1', UserRole.rider);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'rider-1',
      role: UserRole.rider,
      status: UserStatus.active,
    });
    mockRiderRepo.updateProfile.mockResolvedValue({
      id: 'rp-1',
      userId: 'rider-1',
      vehicleType: 'bike',
      isAvailable: true,
      currentLat: new Prisma.Decimal(23.75),
      currentLng: new Prisma.Decimal(90.38),
    });

    const res = await request(app)
      .patch('/api/v1/riders/me/availability')
      .set('Authorization', `Bearer ${token}`)
      .send({ isAvailable: true, currentLat: 23.75, currentLng: 90.38 });

    expect(res.status).toBe(200);
    expect(res.body.data.isAvailable).toBe(true);
  });
});
