import request from 'supertest';
import { Prisma, UserRole, UserStatus } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

const mockCache = new Map<string, string>();

jest.mock('../../src/config/redis', () => ({
  ensureRedisConnected: jest.fn(async () => true),
  redis: {
    status: 'ready',
    connect: jest.fn(),
    get: jest.fn(async (key: string) => mockCache.get(key) ?? null),
    set: jest.fn(async (key: string, val: string) => {
      mockCache.set(key, val);
      return 'OK';
    }),
    del: jest.fn(async (...keys: string[]) => {
      keys.forEach((k) => mockCache.delete(k));
      return keys.length;
    }),
    incr: jest.fn(async (key: string) => {
      const next = Number(mockCache.get(key) ?? '1') + 1;
      mockCache.set(key, String(next));
      return next;
    }),
    scan: jest.fn(async () => ['0', Array.from(mockCache.keys())]),
  },
  checkRedisHealth: jest.fn(async () => 'up'),
  disconnectRedis: jest.fn(),
}));

jest.mock('../../src/repositories/user.repo', () => ({
  userRepository: {
    findAuthStateById: jest.fn(),
  },
}));

jest.mock('../../src/repositories/category.repo', () => ({
  categoryRepository: {
    findAll: jest.fn(),
    findById: jest.fn(),
    findByName: jest.fn(),
    create: jest.fn(),
  },
}));

jest.mock('../../src/repositories/restaurant.repo', () => ({
  restaurantRepository: {
    findManyPublic: jest.fn(),
    countPublic: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
}));

jest.mock('../../src/repositories/menuItem.repo', () => ({
  menuItemRepository: {
    findByRestaurant: jest.fn(),
    findByIdWithRestaurant: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
  },
}));

import app from '../../src/app';
import { signAccessToken } from '../../src/utils/jwt';
import { userRepository } from '../../src/repositories/user.repo';
import { categoryRepository } from '../../src/repositories/category.repo';
import { restaurantRepository } from '../../src/repositories/restaurant.repo';
import { menuItemRepository } from '../../src/repositories/menuItem.repo';

const mockUserRepo = userRepository as jest.Mocked<typeof userRepository>;
const mockCatRepo = categoryRepository as jest.Mocked<typeof categoryRepository>;
const mockRestRepo = restaurantRepository as jest.Mocked<typeof restaurantRepository>;
const mockMenuRepo = menuItemRepository as jest.Mocked<typeof menuItemRepository>;

const REST_ID = '11111111-1111-4111-8111-111111111111';
const CAT_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_ID = '33333333-3333-4333-8333-333333333333';

describe('Phase 4: Catalog & Redis Caching', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCache.clear();
  });

  test('POST /api/v1/categories rejects customer (403) and allows admin (201)', async () => {
    const customerToken = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });

    const forbiddenRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Desserts' });
    expect(forbiddenRes.status).toBe(403);

    const adminToken = signAccessToken('admin-1', UserRole.admin);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'admin-1',
      role: UserRole.admin,
      status: UserStatus.active,
    });
    mockCatRepo.findByName.mockResolvedValue(null);
    mockCatRepo.create.mockResolvedValue({ id: CAT_ID, name: 'Desserts' });

    const createdRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Desserts' });
    expect(createdRes.status).toBe(201);
    expect(createdRes.body.data.name).toBe('Desserts');
  });

  test('GET /api/v1/restaurants caches results in Redis', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockRestRepo.countPublic.mockResolvedValue(1);
    mockRestRepo.findManyPublic.mockResolvedValue([
      {
        id: REST_ID,
        ownerId: 'owner-1',
        name: 'Kacchi Bhai',
        description: 'Biryani',
        address: 'Dhanmondi',
        lat: new Prisma.Decimal(23.7465),
        lng: new Prisma.Decimal(90.376),
        openingTime: null,
        closingTime: null,
        isOpen: true,
        isApproved: true,
        ratingAvg: new Prisma.Decimal(4.5),
      },
    ]);

    const first = await request(app)
      .get('/api/v1/restaurants')
      .set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(200);
    expect(first.body.data).toHaveLength(1);
    expect(first.body.meta.total).toBe(1);
    expect(mockRestRepo.findManyPublic).toHaveBeenCalledTimes(1);

    const second = await request(app)
      .get('/api/v1/restaurants')
      .set('Authorization', `Bearer ${token}`);
    expect(second.status).toBe(200);
    expect(mockRestRepo.findManyPublic).toHaveBeenCalledTimes(1);
  });

  test('PATCH /api/v1/restaurants/:id blocks non-owner (403)', async () => {
    const otherOwnerToken = signAccessToken('owner-2', UserRole.owner);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'owner-2',
      role: UserRole.owner,
      status: UserStatus.active,
    });
    mockRestRepo.findById.mockResolvedValue({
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
      ratingAvg: new Prisma.Decimal(4.5),
      deletedAt: null,
    });

    const res = await request(app)
      .patch(`/api/v1/restaurants/${REST_ID}`)
      .set('Authorization', `Bearer ${otherOwnerToken}`)
      .send({ isOpen: false });

    expect(res.status).toBe(403);
  });

  test('GET /api/v1/restaurants/:id/menu groups items by category and caches', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockRestRepo.findById.mockResolvedValue({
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
      ratingAvg: new Prisma.Decimal(4.5),
      deletedAt: null,
    });
    mockMenuRepo.findByRestaurant.mockResolvedValue([
      {
        id: ITEM_ID,
        restaurantId: REST_ID,
        categoryId: CAT_ID,
        name: 'Kacchi Biryani',
        description: null,
        price: new Prisma.Decimal(350),
        isAvailable: true,
        imageUrl: null,
        deletedAt: null,
        category: { id: CAT_ID, name: 'Biryani' },
      },
    ]);

    const res = await request(app)
      .get(`/api/v1/restaurants/${REST_ID}/menu`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        categoryId: CAT_ID,
        categoryName: 'Biryani',
        items: [
          {
            id: ITEM_ID,
            name: 'Kacchi Biryani',
            description: null,
            price: 350,
            isAvailable: true,
            imageUrl: null,
          },
        ],
      },
    ]);
    expect(mockCache.has(`restaurant:${REST_ID}:menu`)).toBe(true);
  });

  test('DELETE /api/v1/menu-items/:id soft-deletes and invalidates cache', async () => {
    const ownerToken = signAccessToken('owner-1', UserRole.owner);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'owner-1',
      role: UserRole.owner,
      status: UserStatus.active,
    });
    mockMenuRepo.findByIdWithRestaurant.mockResolvedValue({
      id: ITEM_ID,
      restaurantId: REST_ID,
      categoryId: CAT_ID,
      name: 'Kacchi Biryani',
      description: null,
      price: new Prisma.Decimal(350),
      isAvailable: true,
      imageUrl: null,
      deletedAt: null,
      restaurant: { id: REST_ID, ownerId: 'owner-1', deletedAt: null },
    });
    mockCache.set(`restaurant:${REST_ID}:menu`, '[]');

    const res = await request(app)
      .delete(`/api/v1/menu-items/${ITEM_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(mockMenuRepo.softDelete).toHaveBeenCalledWith(ITEM_ID);
    expect(mockCache.has(`restaurant:${REST_ID}:menu`)).toBe(false);
  });

  test('GET /api/v1/restaurants/:id/menu bypasses public cache for owner so unavailable items appear', async () => {
    const ownerToken = signAccessToken('owner-1', UserRole.owner);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'owner-1',
      role: UserRole.owner,
      status: UserStatus.active,
    });
    mockRestRepo.findById.mockResolvedValue({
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
      ratingAvg: new Prisma.Decimal(4.5),
      deletedAt: null,
    });
    mockCache.set(`restaurant:${REST_ID}:menu`, '[]');
    mockMenuRepo.findByRestaurant.mockResolvedValue([
      {
        id: ITEM_ID,
        restaurantId: REST_ID,
        categoryId: CAT_ID,
        name: 'Sold Out Special',
        description: null,
        price: new Prisma.Decimal(400),
        isAvailable: false,
        imageUrl: null,
        deletedAt: null,
        category: { id: CAT_ID, name: 'Biryani' },
      },
    ]);

    const res = await request(app)
      .get(`/api/v1/restaurants/${REST_ID}/menu`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].items[0].isAvailable).toBe(false);
  });
});
