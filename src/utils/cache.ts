import crypto from 'crypto';
import { redis } from '../config/redis';
import { logger } from '../config/logger';

async function ensureConnected(): Promise<boolean> {
  try {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    return true;
  } catch {
    return false;
  }
}

export function hashKey(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16);
}

export async function getCache<T>(key: string): Promise<T | null> {
  try {
    if (!(await ensureConnected())) return null;
    const raw = await redis.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (err) {
    logger.warn('Redis getCache failed', { key, message: (err as Error).message });
    return null;
  }
}

export async function setCache(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  try {
    if (!(await ensureConnected())) return;
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (err) {
    logger.warn('Redis setCache failed', { key, message: (err as Error).message });
  }
}

export async function delCache(key: string): Promise<void> {
  try {
    if (!(await ensureConnected())) return;
    await redis.del(key);
  } catch (err) {
    logger.warn('Redis delCache failed', { key, message: (err as Error).message });
  }
}

export async function delByPrefix(prefix: string): Promise<void> {
  try {
    if (!(await ensureConnected())) return;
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
