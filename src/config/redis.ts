import Redis from 'ioredis';
import { env } from './env';
import { logger } from './logger';
import type { DependencyStatus } from './db';

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  connectTimeout: 3000,
  commandTimeout: 2000,
});

redis.on('error', (err: Error) => {
  logger.warn('Redis error', { message: err.message });
});

let connectPromise: Promise<boolean> | null = null;

/**
 * Single race-guarded connect: concurrent callers share one in-flight
 * `connect()` instead of racing (a naive `if (status === 'wait')` check lets
 * two callers both connect, and the loser throws "Redis is already
 * connecting"). Resolves false if the connection attempt failed.
 */
export function ensureRedisConnected(): Promise<boolean> {
  if (redis.status !== 'wait') {
    return Promise.resolve(true);
  }
  connectPromise ??= redis
    .connect()
    .then(() => true)
    .catch(() => false)
    .finally(() => {
      connectPromise = null;
    });
  return connectPromise;
}

export async function checkRedisHealth(): Promise<DependencyStatus> {
  try {
    if (!(await ensureRedisConnected())) {
      return 'down';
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
