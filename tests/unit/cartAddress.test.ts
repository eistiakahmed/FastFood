import request from 'supertest';
import { Prisma, UserRole, UserStatus } from '@prisma/client';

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

jest.mock('../../src/repositories/address.repo', () => ({
  addressRepository: {
    findByUser: jest.fn(),
    createForUser: jest.fn(),
  },
}));

jest.mock('../../src/repositories/cart.repo', () => ({
  cartRepository: {
    findMenuItemForCart: jest.fn(),
    findCartWithItems: jest.fn(),
    findOrCreateCart: jest.fn(),
    addItem: jest.fn(),
    findCartItemWithCart: jest.fn(),
    updateItemQuantity: jest.fn(),
    removeItemAndSyncCart: jest.fn(),
  },
}));

import app from '../../src/app';
import { signAccessToken } from '../../src/utils/jwt';
import { calculatePriceSummary } from '../../src/utils/pricing';
import { userRepository } from '../../src/repositories/user.repo';
import { addressRepository } from '../../src/repositories/address.repo';
import { cartRepository } from '../../src/repositories/cart.repo';

const mockUserRepo = userRepository as jest.Mocked<typeof userRepository>;
const mockAddrRepo = addressRepository as jest.Mocked<typeof addressRepository>;
const mockCartRepo = cartRepository as jest.Mocked<typeof cartRepository>;

const REST_A = '11111111-1111-4111-8111-111111111111';
const REST_B = '22222222-2222-4222-8222-222222222222';
const ITEM_1 = '33333333-3333-4333-8333-333333333333';
const CART_ITEM_1 = '44444444-4444-4444-8444-444444444444';

describe('Phase 5: Cart, Addresses & Security', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Non-customer role is rejected with 403 on /addresses and /cart', async () => {
    const ownerToken = signAccessToken('owner-1', UserRole.owner);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'owner-1',
      role: UserRole.owner,
      status: UserStatus.active,
    });

    const resAddr = await request(app)
      .get('/api/v1/addresses')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(resAddr.status).toBe(403);

    const resCart = await request(app)
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(resCart.status).toBe(403);
  });

  test('POST /api/v1/addresses creates customer address', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockAddrRepo.createForUser.mockResolvedValue({
      id: 'addr-1',
      userId: 'cust-1',
      label: 'Home',
      addressLine: 'House 12, Road 5, Dhanmondi',
      lat: new Prisma.Decimal(23.7461),
      lng: new Prisma.Decimal(90.3742),
      isDefault: true,
    });

    const res = await request(app)
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        label: 'Home',
        addressLine: 'House 12, Road 5, Dhanmondi',
        lat: 23.7461,
        lng: 90.3742,
        isDefault: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.isDefault).toBe(true);
  });

  test('POST /api/v1/cart/items returns 409 on different restaurant unless clearCart is true', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockCartRepo.findMenuItemForCart.mockResolvedValue({
      id: ITEM_1,
      restaurantId: REST_B,
      categoryId: 'cat-1',
      name: 'Burger',
      description: null,
      price: new Prisma.Decimal(400),
      isAvailable: true,
      imageUrl: null,
      deletedAt: null,
      restaurant: {
        id: REST_B,
        name: 'Burger Lab',
        isApproved: true,
        isOpen: true,
        deletedAt: null,
      },
    });
    mockCartRepo.findOrCreateCart.mockResolvedValue({
      id: 'cart-1',
      customerId: 'cust-1',
      restaurantId: REST_A,
      updatedAt: new Date(),
      _count: { items: 1 },
    });

    const conflictRes = await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ menuItemId: ITEM_1, quantity: 2 });

    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.message).toBe('Cart contains items from another restaurant');

    mockCartRepo.findCartWithItems.mockResolvedValue({
      id: 'cart-1',
      customerId: 'cust-1',
      restaurantId: REST_B,
      updatedAt: new Date(),
      restaurant: { id: REST_B, name: 'Burger Lab', isOpen: true },
      items: [
        {
          id: CART_ITEM_1,
          cartId: 'cart-1',
          menuItemId: ITEM_1,
          quantity: 2,
          menuItem: {
            id: ITEM_1,
            name: 'Burger',
            price: new Prisma.Decimal(400),
            isAvailable: true,
            imageUrl: null,
          },
        },
      ],
    });

    const overrideRes = await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ menuItemId: ITEM_1, quantity: 2, clearCart: true });

    expect(overrideRes.status).toBe(201);
    expect(overrideRes.body.data.subtotal).toBe(800);
    expect(overrideRes.body.data.deliveryFee).toBe(50);
    expect(overrideRes.body.data.total).toBe(850);
  });

  test('PATCH /api/v1/cart/items/:id blocks IDOR from another customer (403)', async () => {
    const token = signAccessToken('cust-2', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-2',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockCartRepo.findCartItemWithCart.mockResolvedValue({
      id: CART_ITEM_1,
      cartId: 'cart-1',
      menuItemId: ITEM_1,
      quantity: 1,
      cart: { id: 'cart-1', customerId: 'cust-1' },
    });

    const res = await request(app)
      .patch(`/api/v1/cart/items/${CART_ITEM_1}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 3 });

    expect(res.status).toBe(403);
  });

  test('calculatePriceSummary never produces negative totals', () => {
    const summary = calculatePriceSummary([{ unitPrice: 100, quantity: 1 }], 50, 500);
    expect(summary.total).toBe(0);
  });
});
