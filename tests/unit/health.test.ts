import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5432/foodnest';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

jest.mock('../../src/config/db', () => ({
  checkDatabaseHealth: jest.fn(),
  disconnectDatabase: jest.fn(),
}));

jest.mock('../../src/config/redis', () => ({
  ensureRedisConnected: jest.fn(async () => true),
  checkRedisHealth: jest.fn(),
  disconnectRedis: jest.fn(),
}));

import app from '../../src/app';
import { checkDatabaseHealth } from '../../src/config/db';
import { checkRedisHealth } from '../../src/config/redis';

const mockCheckDb = checkDatabaseHealth as jest.MockedFunction<typeof checkDatabaseHealth>;
const mockCheckRedis = checkRedisHealth as jest.MockedFunction<typeof checkRedisHealth>;

const BASE_TIME = 1_700_000_000_000;
let now = BASE_TIME;
let dateSpy: jest.SpyInstance;

describe('Phase 1: Health & Error Handling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    now += 60_000; // each test starts with any prior cache expired
    dateSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    dateSpy.mockRestore();
  });

  test('GET /health returns 200 when database and redis are up', async () => {
    mockCheckDb.mockResolvedValue('up');
    mockCheckRedis.mockResolvedValue('up');

    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.services).toEqual({ database: 'up', redis: 'up' });
  });

  test('GET /api/v1/health returns 503 when a dependency is down', async () => {
    mockCheckDb.mockResolvedValue('up');
    mockCheckRedis.mockResolvedValue('down');

    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.services).toEqual({ database: 'up', redis: 'down' });
  });

  test('caches dependency checks within the TTL and re-checks after expiry', async () => {
    mockCheckDb.mockResolvedValue('up');
    mockCheckRedis.mockResolvedValue('up');

    await request(app).get('/health');
    await request(app).get('/health');

    expect(mockCheckDb).toHaveBeenCalledTimes(1);
    expect(mockCheckRedis).toHaveBeenCalledTimes(1);

    // Advance past the 5s TTL: dependencies are re-checked and state changes surface
    now += 5001;
    mockCheckDb.mockResolvedValue('down');
    mockCheckRedis.mockResolvedValue('down');

    const res = await request(app).get('/health');

    expect(mockCheckDb).toHaveBeenCalledTimes(2);
    expect(res.status).toBe(503);
    expect(res.body.data.status).toBe('degraded');
  });

  test('Unknown route returns standardized 404 envelope', async () => {
    const res = await request(app).get('/api/v1/non-existent');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: 'Route not found: GET /api/v1/non-existent',
    });
  });
});
