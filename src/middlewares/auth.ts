import type { NextFunction, Request, Response } from 'express';
import { UserStatus, type UserRole } from '@prisma/client';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { getCache, setCache } from '../utils/cache';
import { verifyAccessToken } from '../utils/jwt';
import { userRepository } from '../repositories/user.repo';

const AUTH_CACHE_TTL_SECONDS = 30;

export interface AuthUser {
  id: string;
  role: UserRole;
  status: UserStatus;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Unauthorized');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'Unauthorized');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new ApiError(401, 'Unauthorized');
    }

    const cacheKey = `auth:user:${payload.sub}`;
    let user = await getCache<AuthUser>(cacheKey);
    if (!user) {
      user = await userRepository.findAuthStateById(payload.sub);
      if (user) {
        void setCache(cacheKey, user, AUTH_CACHE_TTL_SECONDS);
      }
    }
    if (!user || user.status === UserStatus.blocked) {
      throw new ApiError(401, 'Unauthorized');
    }

    req.user = user;
    next();
  }
);
