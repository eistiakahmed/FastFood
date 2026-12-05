import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { checkDatabaseHealth } from '../config/db';
import { checkRedisHealth } from '../config/redis';

const router = Router();

// Cache the dependency probe briefly: /health is unauthenticated, so without
// this a single client could hammer Postgres and Redis with cheap requests.
const HEALTH_CACHE_TTL_MS = 5000;
let healthCache: { status: number; body: Record<string, unknown>; at: number } | null = null;

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const now = Date.now();
    if (healthCache && now - healthCache.at < HEALTH_CACHE_TTL_MS) {
      return res.status(healthCache.status).json(healthCache.body);
    }

    const [database, redis] = await Promise.all([checkDatabaseHealth(), checkRedisHealth()]);
    const healthy = database === 'up' && redis === 'up';

    const body = {
      success: healthy,
      message: healthy ? 'Service is healthy' : 'Service is degraded',
      data: {
        status: healthy ? 'ok' : 'degraded',
        uptime: Number(process.uptime().toFixed(2)),
        timestamp: new Date().toISOString(),
        services: {
          database,
          redis,
        },
      },
    };

    healthCache = { status: healthy ? 200 : 503, body, at: now };
    return res.status(healthy ? 200 : 503).json(body);
  })
);

export default router;
