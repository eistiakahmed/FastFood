import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { checkDatabaseHealth } from '../config/db';
import { checkRedisHealth } from '../config/redis';

const router = Router();

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [database, redis] = await Promise.all([checkDatabaseHealth(), checkRedisHealth()]);
    const healthy = database === 'up' && redis === 'up';

    return res.status(healthy ? 200 : 503).json({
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
    });
  })
);

export default router;
