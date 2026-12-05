import type { Request, RequestHandler } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { env } from '../config/env';
import { redis } from '../config/redis';

function createLimiter(
  windowMs: number,
  limit: number,
  prefix: string,
  keyGenerator?: (req: Request) => string
): RequestHandler {
  if (env.NODE_ENV === 'test') {
    return (_req, _res, next) => next();
  }

  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: true,
    ...(keyGenerator ? { keyGenerator } : {}),
    message: { success: false, message: 'Too many requests, please try again later' },
    store: new RedisStore({
      prefix: `rl:${prefix}:`,
      // ioredis.call accepts (command, ...args)
      sendCommand: (...args: string[]) => redis.call(args[0], ...args.slice(1)) as Promise<never>,
    }),
  });
}

export const authLimiter = createLimiter(15 * 60 * 1000, 20, 'auth');
export const apiLimiter = createLimiter(
  15 * 60 * 1000,
  200,
  'api',
  (req) => req.user?.id ?? ipKeyGenerator(req.ip ?? '127.0.0.1')
);
