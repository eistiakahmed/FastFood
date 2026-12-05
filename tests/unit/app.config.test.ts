import request from 'supertest';
import type { Express } from 'express';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

jest.mock('../../src/middlewares/rateLimit', () => ({
  authLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
  apiLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import app from '../../src/app';

describe('App deployment configuration', () => {
  test('trusts exactly one reverse proxy hop (nginx X-Forwarded-For)', () => {
    expect(app.get('trust proxy')).toBe(1);
  });

  test('mounts swagger docs in non-production environments', async () => {
    const res = await request(app).get('/api-docs.json');

    expect(res.status).toBe(200);
    expect(String(res.body.openapi)).toMatch(/^3\.0\.\d+$/);
  });

  test('does NOT mount swagger docs in production', async () => {
    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    let prodApp: Express | null = null;

    await jest.isolateModulesAsync(async () => {
      prodApp = (await import('../../src/app')).default;
      const { disconnectDatabase } = await import('../../src/config/db');
      const { disconnectRedis } = await import('../../src/config/redis');

      const res = await request(prodApp!).get('/api-docs');
      expect(res.status).toBe(404);

      const specRes = await request(prodApp!).get('/api-docs.json');
      expect(specRes.status).toBe(404);

      // The isolated production registry creates real clients (rate-limit RedisStore
      // connects eagerly); close them so Jest can exit.
      await disconnectDatabase();
      await disconnectRedis();
    });

    process.env.NODE_ENV = previousEnv;
  });
});
