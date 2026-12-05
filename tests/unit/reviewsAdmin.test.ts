import request from 'supertest';
import { OrderStatus, Prisma, UserRole, UserStatus } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

jest.mock('../../src/config/redis', () => ({
  ensureRedisConnected: jest.fn(async () => true),
  redis: {
    status: 'ready',
    connect: jest.fn(),
    del: jest.fn(),
    incr: jest.fn(async () => 2),
    scan: jest.fn(async () => ['0', []]),
  },
  checkRedisHealth: jest.fn(async () => 'up'),
  disconnectRedis: jest.fn(),
}));

jest.mock('../../src/repositories/user.repo', () => ({
  userRepository: {
    findAuthStateById: jest.fn(),
  },
}));

jest.mock('../../src/repositories/order.repo', () => ({
  orderRepository: {
    findByIdWithRelations: jest.fn(),
  },
}));

jest.mock('../../src/repositories/review.repo', () => ({
  reviewRepository: {
    createAndRecalculateTransaction: jest.fn(),
    findByRestaurant: jest.fn(),
  },
}));

jest.mock('../../src/repositories/admin.repo', () => ({
  adminRepository: {
    findAllOrders: jest.fn(),
    updateUserStatus: jest.fn(),
    approveRestaurant: jest.fn(),
  },
}));

import app from '../../src/app';
import { ApiError } from '../../src/utils/ApiError';
import { signAccessToken } from '../../src/utils/jwt';
import { userRepository } from '../../src/repositories/user.repo';
import { orderRepository } from '../../src/repositories/order.repo';
import { reviewRepository } from '../../src/repositories/review.repo';
import { adminRepository } from '../../src/repositories/admin.repo';

const mockUserRepo = userRepository as jest.Mocked<typeof userRepository>;
const mockOrderRepo = orderRepository as jest.Mocked<typeof orderRepository>;
const mockReviewRepo = reviewRepository as jest.Mocked<typeof reviewRepository>;
const mockAdminRepo = adminRepository as jest.Mocked<typeof adminRepository>;

const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const REST_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_ID = '44444444-4444-4444-8444-444444444444';

describe('Phase 8: Reviews & Admin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('POST /api/v1/orders/:id/reviews rejects non-delivered order (409)', async () => {
    const token = signAccessToken(USER_ID, UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: USER_ID,
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockOrderRepo.findByIdWithRelations.mockResolvedValue({
      id: ORDER_ID,
      customerId: USER_ID,
      restaurantId: REST_ID,
      addressId: 'addr-1',
      couponId: null,
      status: OrderStatus.PLACED,
      subtotal: new Prisma.Decimal(500),
      deliveryFee: new Prisma.Decimal(50),
      discount: new Prisma.Decimal(0),
      total: new Prisma.Decimal(550),
      placedAt: new Date(),
      updatedAt: new Date(),
      restaurant: { id: REST_ID, name: 'Kacchi Bhai', ownerId: 'owner-1' },
      address: {} as never,
      items: [],
      payment: null,
      delivery: null,
    });

    const res = await request(app)
      .post(`/api/v1/orders/${ORDER_ID}/reviews`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 5, comment: 'Great!' });

    expect(res.status).toBe(409);
  });

  test('POST /api/v1/orders/:id/reviews creates review (201) and rejects duplicate (409)', async () => {
    const token = signAccessToken(USER_ID, UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: USER_ID,
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockOrderRepo.findByIdWithRelations.mockResolvedValue({
      id: ORDER_ID,
      customerId: USER_ID,
      restaurantId: REST_ID,
      addressId: 'addr-1',
      couponId: null,
      status: OrderStatus.DELIVERED,
      subtotal: new Prisma.Decimal(500),
      deliveryFee: new Prisma.Decimal(50),
      discount: new Prisma.Decimal(0),
      total: new Prisma.Decimal(550),
      placedAt: new Date(),
      updatedAt: new Date(),
      restaurant: { id: REST_ID, name: 'Kacchi Bhai', ownerId: 'owner-1' },
      address: {} as never,
      items: [],
      payment: null,
      delivery: null,
    });
    mockReviewRepo.createAndRecalculateTransaction.mockResolvedValueOnce({
      id: 'rev-1',
      orderId: ORDER_ID,
      customerId: USER_ID,
      restaurantId: REST_ID,
      rating: 5,
      comment: 'Awesome',
      createdAt: new Date(),
    });

    const created = await request(app)
      .post(`/api/v1/orders/${ORDER_ID}/reviews`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 5, comment: 'Awesome' });
    expect(created.status).toBe(201);

    mockReviewRepo.createAndRecalculateTransaction.mockRejectedValueOnce(
      new ApiError(409, 'Order has already been reviewed')
    );

    const dup = await request(app)
      .post(`/api/v1/orders/${ORDER_ID}/reviews`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 5 });
    expect(dup.status).toBe(409);
  });

  test('Admin routes enforce ADMIN role (403) and prevent self-blocking (400)', async () => {
    const customerToken = signAccessToken(USER_ID, UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: USER_ID,
      role: UserRole.customer,
      status: UserStatus.active,
    });

    const forbidden = await request(app)
      .get('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);

    const adminToken = signAccessToken(ADMIN_ID, UserRole.admin);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: ADMIN_ID,
      role: UserRole.admin,
      status: UserStatus.active,
    });

    const selfBlock = await request(app)
      .patch(`/api/v1/admin/users/${ADMIN_ID}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'blocked' });
    expect(selfBlock.status).toBe(400);
  });

  test('PATCH /api/v1/admin/restaurants/:id/approve approves restaurant', async () => {
    const adminToken = signAccessToken(ADMIN_ID, UserRole.admin);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: ADMIN_ID,
      role: UserRole.admin,
      status: UserStatus.active,
    });
    mockAdminRepo.approveRestaurant.mockResolvedValue({
      id: REST_ID,
      ownerId: 'owner-1',
      name: 'Kacchi Bhai',
      description: null,
      address: 'Dhanmondi',
      lat: null,
      lng: null,
      openingTime: null,
      closingTime: null,
      isOpen: true,
      isApproved: true,
      ratingAvg: new Prisma.Decimal(0),
      deletedAt: null,
    });

    const res = await request(app)
      .patch(`/api/v1/admin/restaurants/${REST_ID}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isApproved: true });

    expect(res.status).toBe(200);
    expect(res.body.data.isApproved).toBe(true);
  });
});
