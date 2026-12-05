import crypto from 'crypto';
import { redis, ensureRedisConnected } from '../config/redis';
import { logger } from '../config/logger';

const inFlight = new Map<string, Promise<unknown>>();

export function singleFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = fn().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export function hashKey(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16);
}

export async function getCache<T>(key: string): Promise<T | null> {
  try {
    if (!(await ensureRedisConnected())) return null;
    const raw = await redis.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (err) {
    logger.warn('Redis getCache failed', { key, message: (err as Error).message });
    return null;
  }
}

export async function setCache(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  try {
    if (!(await ensureRedisConnected())) return;
    // Add up to 10% random jitter to prevent simultaneous cache-stampede expirations
    const jitter = ttlSeconds >= 10 ? Math.floor(Math.random() * Math.max(1, Math.floor(ttlSeconds * 0.1))) : 0;
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds + jitter);
  } catch (err) {
    logger.warn('Redis setCache failed', { key, message: (err as Error).message });
  }
}

export async function delCache(key: string): Promise<void> {
  try {
    if (!(await ensureRedisConnected())) return;
    await redis.del(key);
  } catch (err) {
    logger.warn('Redis delCache failed', { key, message: (err as Error).message });
  }
}

export async function getCacheVersion(versionKey: string): Promise<string> {
  try {
    if (!(await ensureRedisConnected())) return '1';
    return (await redis.get(versionKey)) ?? '1';
  } catch (err) {
    logger.warn('Redis getCacheVersion failed', { versionKey, message: (err as Error).message });
    return '1';
  }
}

export async function bumpCacheVersion(versionKey: string): Promise<void> {
  try {
    if (!(await ensureRedisConnected())) return;
    await redis.incr(versionKey);
  } catch (err) {
    logger.warn('Redis bumpCacheVersion failed', { versionKey, message: (err as Error).message });
  }
}

export async function delByPrefix(prefix: string): Promise<void> {
  try {
    if (!(await ensureRedisConnected())) return;
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== '0');
  } catch (err) {
    logger.warn('Redis delByPrefix failed', { prefix, message: (err as Error).message });
  }
}
