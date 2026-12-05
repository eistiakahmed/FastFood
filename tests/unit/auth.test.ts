import request from 'supertest';
import bcrypt from 'bcrypt';
import { UserRole, UserStatus } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

const mockRedisStore = new Map<string, string>();

jest.mock('../../src/config/redis', () => ({
  redis: {
    status: 'ready',
    connect: jest.fn(),
    set: jest.fn(async (key: string, val: string) => {
      mockRedisStore.set(key, val);
      return 'OK';
    }),
    get: jest.fn(async (key: string) => mockRedisStore.get(key) ?? null),
    del: jest.fn(async (key: string) => {
      const existed = mockRedisStore.delete(key);
      return existed ? 1 : 0;
    }),
  },
  checkRedisHealth: jest.fn(async () => 'up'),
  disconnectRedis: jest.fn(),
}));

jest.mock('../../src/repositories/user.repo', () => ({
  userRepository: {
    findByEmail: jest.fn(),
    findByPhone: jest.fn(),
    findByEmailOrPhoneWithPassword: jest.fn(),
    findAuthStateById: jest.fn(),
    findById: jest.fn(),
    createUser: jest.fn(),
    updateProfile: jest.fn(),
  },
}));

import app from '../../src/app';
import { userRepository } from '../../src/repositories/user.repo';
import { signAccessToken } from '../../src/utils/jwt';
import { requireRole } from '../../src/middlewares/role';
import { ApiError } from '../../src/utils/ApiError';

const mockRepo = userRepository as jest.Mocked<typeof userRepository>;

describe('Phase 3: Auth, Users & Security Middlewares', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRedisStore.clear();
  });

  test('POST /api/v1/auth/register creates customer and returns tokens', async () => {
    mockRepo.findByEmail.mockResolvedValue(null);
    mockRepo.findByPhone.mockResolvedValue(null);
    mockRepo.createUser.mockResolvedValue({
      id: 'user-1',
      name: 'Rahim Uddin',
      email: 'rahim@example.com',
      phone: '01712345678',
      role: UserRole.customer,
      status: UserStatus.active,
      createdAt: new Date(),
    });

    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Rahim Uddin',
      email: 'rahim@example.com',
      phone: '01712345678',
      password: 'Strong@123',
      role: 'customer',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(mockRedisStore.size).toBe(1);
  });

  test('POST /api/v1/auth/register rejects admin role with 403', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Fake Admin',
      email: 'admin2@example.com',
      phone: '01712345679',
      password: 'Strong@123',
      role: 'admin',
    });

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('This role cannot be registered');
  });

  test('POST /api/v1/auth/register validates phone and password', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Rahim',
      email: 'rahim@example.com',
      phone: '12345',
      password: 'weak',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
  });

  test('POST /api/v1/auth/login rejects blocked user with 403', async () => {
    const hash = await bcrypt.hash('Strong@123', 8);
    mockRepo.findByEmailOrPhoneWithPassword.mockResolvedValue({
      id: 'user-2',
      name: 'Blocked User',
      email: 'blocked@example.com',
      phone: '01712345680',
      role: UserRole.customer,
      status: UserStatus.blocked,
      createdAt: new Date(),
      passwordHash: hash,
    });

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'blocked@example.com',
      password: 'Strong@123',
    });

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Account is blocked');
  });

  test('POST /api/v1/auth/refresh rotates token and rejects replay', async () => {
    const hash = await bcrypt.hash('Strong@123', 8);
    mockRepo.findByEmailOrPhoneWithPassword.mockResolvedValue({
      id: 'user-1',
      name: 'Rahim',
      email: 'rahim@example.com',
      phone: '01712345678',
      role: UserRole.customer,
      status: UserStatus.active,
      createdAt: new Date(),
      passwordHash: hash,
    });
    mockRepo.findAuthStateById.mockResolvedValue({
      id: 'user-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'rahim@example.com',
      password: 'Strong@123',
    });
    const oldRefreshToken = loginRes.body.data.refreshToken;

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefreshToken });

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeDefined();
    expect(refreshRes.body.data.refreshToken).not.toBe(oldRefreshToken);

    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefreshToken });

    expect(replayRes.status).toBe(401);
  });

  test('GET /api/v1/users/me rejects blocked user token', async () => {
    const token = signAccessToken('user-blocked', UserRole.customer);
    mockRepo.findAuthStateById.mockResolvedValue({
      id: 'user-blocked',
      role: UserRole.customer,
      status: UserStatus.blocked,
    });

    const res = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
  });

  test('requireRole enforces RBAC permissions', () => {
    const middleware = requireRole(UserRole.owner, UserRole.admin);
    const next = jest.fn();

    middleware(
      { user: { id: 'u1', role: UserRole.customer, status: UserStatus.active } } as never,
      {} as never,
      next
    );

    expect(next).toHaveBeenCalledWith(expect.any(ApiError));
    expect((next.mock.calls[0][0] as ApiError).statusCode).toBe(403);
  });
});
