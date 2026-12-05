import request from 'supertest';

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

import app from '../../src/app';

describe('Phase 10: OpenAPI 3 / Swagger Docs', () => {
  test('GET /api-docs.json serves valid OpenAPI 3.0.3 spec with all endpoints', async () => {
    const res = await request(app).get('/api-docs.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.info.title).toBe('FoodNest Backend API');
    expect(res.body.paths['/orders']).toBeDefined();
    expect(res.body.paths['/deliveries/{id}/status']).toBeDefined();
    expect(res.body.paths['/admin/restaurants/{id}/approve']).toBeDefined();
  });

  test('GET /api-docs/ serves Swagger UI HTML', async () => {
    const res = await request(app).get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Swagger UI');
  });
});
