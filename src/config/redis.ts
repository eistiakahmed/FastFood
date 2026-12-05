import Redis from 'ioredis';
import { env } from './env';
import { logger } from './logger';
import type { DependencyStatus } from './db';

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  connectTimeout: 3000,
});

redis.on('error', (err: Error) => {
  logger.warn('Redis error', { message: err.message });
});

export async function checkRedisHealth(): Promise<DependencyStatus> {
  try {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const pong = await redis.ping();
    return pong === 'PONG' ? 'up' : 'down';
  } catch {
    return 'down';
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redis.status !== 'end' && redis.status !== 'wait') {
    await redis.quit();
  }
}
