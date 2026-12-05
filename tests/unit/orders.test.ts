import request from 'supertest';
import { DiscountType, OrderStatus, PaymentMethod, PaymentStatus, Prisma, UserRole, UserStatus } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

const mockIdempStore = new Map<string, string>();

jest.mock('../../src/config/redis', () => ({
  ensureRedisConnected: jest.fn(async () => true),
  redis: {
    status: 'ready',
    connect: jest.fn(),
    get: jest.fn(async (key: string) => mockIdempStore.get(key) ?? null),
    set: jest.fn(async (key: string, val: string, ...args: unknown[]) => {
      if (args.includes('NX') && mockIdempStore.has(key)) return null;
      mockIdempStore.set(key, val);
      return 'OK';
    }),
    del: jest.fn(async (key: string) => {
      mockIdempStore.delete(key);
      return 1;
    }),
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
    placeOrderTransaction: jest.fn(),
    findManyByCustomer: jest.fn(),
    findManyByOwner: jest.fn(),
    findByIdWithRelations: jest.fn(),
    transitionStatusTransaction: jest.fn(),
  },
}));

jest.mock('../../src/repositories/coupon.repo', () => ({
  couponRepository: {
    findByCode: jest.fn(),
    create: jest.fn(),
    atomicIncrementUsage: jest.fn(),
  },
}));

jest.mock('../../src/repositories/cart.repo', () => ({
  cartRepository: {
    findCartWithItems: jest.fn(),
  },
}));

import app from '../../src/app';
import { signAccessToken } from '../../src/utils/jwt';
import { ApiError } from '../../src/utils/ApiError';
import { calculateCouponDiscount } from '../../src/utils/pricing';
import { canRoleTransitionOrder, isValidOrderTransition } from '../../src/constants/orderStatus';
import { userRepository } from '../../src/repositories/user.repo';
import { orderRepository } from '../../src/repositories/order.repo';
import { couponRepository } from '../../src/repositories/coupon.repo';
import { cartRepository } from '../../src/repositories/cart.repo';

const mockUserRepo = userRepository as jest.Mocked<typeof userRepository>;
const mockOrderRepo = orderRepository as jest.Mocked<typeof orderRepository>;
const mockCouponRepo = couponRepository as jest.Mocked<typeof couponRepository>;
const mockCartRepo = cartRepository as jest.Mocked<typeof cartRepository>;

const CART_ID = '11111111-1111-4111-8111-111111111111';
const ADDR_ID = '22222222-2222-4222-8222-222222222222';
const ORDER_ID = '33333333-3333-4333-8333-333333333333';

describe('Phase 6: Orders, Pricing & Coupons', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIdempStore.clear();
  });

  test('Order state machine enforces transitions and roles', () => {
    expect(isValidOrderTransition(OrderStatus.PLACED, OrderStatus.ACCEPTED)).toBe(true);
    expect(isValidOrderTransition(OrderStatus.PLACED, OrderStatus.DELIVERED)).toBe(false);
    expect(canRoleTransitionOrder(OrderStatus.PLACED, OrderStatus.CANCELLED, UserRole.customer)).toBe(true);
    expect(canRoleTransitionOrder(OrderStatus.ACCEPTED, OrderStatus.CANCELLED, UserRole.customer)).toBe(false);
    expect(canRoleTransitionOrder(OrderStatus.ACCEPTED, OrderStatus.CANCELLED, UserRole.admin)).toBe(true);
  });

  test('calculateCouponDiscount caps fixed and percentage discounts at subtotal', () => {
    expect(calculateCouponDiscount(700, DiscountType.percentage, 20)).toBe(140);
    expect(calculateCouponDiscount(100, DiscountType.fixed, 250)).toBe(100);
  });

  test('POST /api/v1/orders places order and formats response', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockOrderRepo.placeOrderTransaction.mockResolvedValue({
      id: ORDER_ID,
      customerId: 'cust-1',
      restaurantId: 'rest-1',
      addressId: ADDR_ID,
      couponId: 'coup-1',
      status: OrderStatus.PLACED,
      subtotal: new Prisma.Decimal(700),
      deliveryFee: new Prisma.Decimal(50),
      discount: new Prisma.Decimal(140),
      total: new Prisma.Decimal(610),
      placedAt: new Date(),
      updatedAt: new Date(),
      restaurant: { id: 'rest-1', name: 'Kacchi Bhai', ownerId: 'owner-1' },
      items: [
        {
          id: 'oi-1',
          orderId: ORDER_ID,
          menuItemId: 'mi-1',
          quantity: 2,
          unitPrice: new Prisma.Decimal(350),
          menuItem: { id: 'mi-1', name: 'Kacchi Biryani' },
        },
      ],
      payment: { method: PaymentMethod.cod, status: PaymentStatus.pending },
    });

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cartId: CART_ID,
        addressId: ADDR_ID,
        paymentMethod: 'cod',
        couponCode: 'WELCOME20',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.orderId).toBe(ORDER_ID);
    expect(res.body.data.total).toBe(610);
  });

  test('POST /api/v1/orders propagates 422 on exhausted coupon', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockOrderRepo.placeOrderTransaction.mockRejectedValue(
      new ApiError(422, 'Coupon usage limit reached')
    );

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        cartId: CART_ID,
        addressId: ADDR_ID,
        paymentMethod: 'cod',
        couponCode: 'WELCOME20',
      });

    expect(res.status).toBe(422);
  });

  test('GET /api/v1/orders/:id blocks unrelated customer (403)', async () => {
    const token = signAccessToken('cust-2', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-2',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockOrderRepo.findByIdWithRelations.mockResolvedValue({
      id: ORDER_ID,
      customerId: 'cust-1',
      restaurantId: 'rest-1',
      addressId: ADDR_ID,
      couponId: null,
      status: OrderStatus.PLACED,
      subtotal: new Prisma.Decimal(500),
      deliveryFee: new Prisma.Decimal(50),
      discount: new Prisma.Decimal(0),
      total: new Prisma.Decimal(550),
      placedAt: new Date(),
      updatedAt: new Date(),
      restaurant: { id: 'rest-1', name: 'Kacchi Bhai', ownerId: 'owner-1' },
      address: {} as never,
      items: [],
      payment: null,
      delivery: null,
    });

    const res = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test('PATCH /api/v1/orders/:id/status triggers refund on CANCELLED', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockOrderRepo.findByIdWithRelations.mockResolvedValue({
      id: ORDER_ID,
      customerId: 'cust-1',
      restaurantId: 'rest-1',
      addressId: ADDR_ID,
      couponId: null,
      status: OrderStatus.PLACED,
      subtotal: new Prisma.Decimal(500),
      deliveryFee: new Prisma.Decimal(50),
      discount: new Prisma.Decimal(0),
      total: new Prisma.Decimal(550),
      placedAt: new Date(),
      updatedAt: new Date(),
      restaurant: { id: 'rest-1', name: 'Kacchi Bhai', ownerId: 'owner-1' },
      address: {} as never,
      items: [],
      payment: null,
      delivery: null,
    });
    mockOrderRepo.transitionStatusTransaction.mockResolvedValue({
      id: ORDER_ID,
      status: OrderStatus.CANCELLED,
      payment: { method: PaymentMethod.bkash, status: PaymentStatus.refunded },
    } as never);

    const res = await request(app)
      .patch(`/api/v1/orders/${ORDER_ID}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'CANCELLED' });

    expect(res.status).toBe(200);
    expect(mockOrderRepo.transitionStatusTransaction).toHaveBeenCalledWith({
      orderId: ORDER_ID,
      fromStatus: OrderStatus.PLACED,
      toStatus: OrderStatus.CANCELLED,
      shouldRefund: true,
    });
  });

  test('POST /api/v1/coupons/validate previews discount against cart', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockCartRepo.findCartWithItems.mockResolvedValue({
      id: CART_ID,
      customerId: 'cust-1',
      restaurantId: 'rest-1',
      updatedAt: new Date(),
      restaurant: { id: 'rest-1', name: 'Kacchi Bhai', isOpen: true },
      items: [
        {
          id: 'ci-1',
          cartId: CART_ID,
          menuItemId: 'mi-1',
          quantity: 2,
          menuItem: {
            id: 'mi-1',
            name: 'Kacchi Biryani',
            price: new Prisma.Decimal(350),
            isAvailable: true,
            imageUrl: null,
          },
        },
      ],
    });
    mockCouponRepo.findByCode.mockResolvedValue({
      id: 'coup-1',
      code: 'WELCOME20',
      discountType: DiscountType.percentage,
      discountValue: new Prisma.Decimal(20),
      expiresAt: null,
      usageLimit: 100,
      usedCount: 1,
    });

    const res = await request(app)
      .post('/api/v1/coupons/validate')
      .set('Authorization', `Bearer ${token}`)
      .send({ code: 'welcome20' });

    expect(res.status).toBe(200);
    expect(res.body.data.discount).toBe(140);
    expect(res.body.data.total).toBe(610);
  });

  test('POST /api/v1/orders replays cached response for duplicate Idempotency-Key', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockOrderRepo.placeOrderTransaction.mockResolvedValue({
      id: ORDER_ID,
      customerId: 'cust-1',
      restaurantId: 'rest-1',
      addressId: ADDR_ID,
      couponId: null,
      status: OrderStatus.PLACED,
      subtotal: new Prisma.Decimal(500),
      deliveryFee: new Prisma.Decimal(50),
      discount: new Prisma.Decimal(0),
      total: new Prisma.Decimal(550),
      placedAt: new Date(),
      updatedAt: new Date(),
      restaurant: { id: 'rest-1', name: 'Kacchi Bhai', ownerId: 'owner-1' },
      items: [],
      payment: { method: PaymentMethod.cod, status: PaymentStatus.pending },
    });

    const first = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'idem-key-123')
      .send({ cartId: CART_ID, addressId: ADDR_ID, paymentMethod: 'cod' });
    expect(first.status).toBe(201);
    expect(mockOrderRepo.placeOrderTransaction).toHaveBeenCalledTimes(1);

    const replay = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'idem-key-123')
      .send({ cartId: CART_ID, addressId: ADDR_ID, paymentMethod: 'cod' });
    expect(replay.status).toBe(201);
    expect(replay.body.data.orderId).toBe(ORDER_ID);
    expect(mockOrderRepo.placeOrderTransaction).toHaveBeenCalledTimes(1);
  });

  test('POST /api/v1/orders returns 409 when Idempotency-Key is in progress', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockIdempStore.set('idemp:order:cust-1:in-flight-key', JSON.stringify({ state: 'in_progress' }));

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'in-flight-key')
      .send({ cartId: CART_ID, addressId: ADDR_ID, paymentMethod: 'cod' });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Order request already in progress');
  });
});
