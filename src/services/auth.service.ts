import bcrypt from 'bcrypt';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import { env } from '../config/env';
import { redis, ensureRedisConnected } from '../config/redis';
import { userRepository, type PublicUser } from '../repositories/user.repo';
import { ApiError } from '../utils/ApiError';
import { parseDurationToSeconds } from '../utils/duration';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';

// Derived from the same env var as the JWT expiry so the Redis whitelist
// can never silently desync from the token's actual lifetime.
const REFRESH_TTL_SECONDS = parseDurationToSeconds(env.JWT_REFRESH_EXPIRES);

function refreshKey(userId: string, tokenId: string): string {
  return `refresh:${userId}:${tokenId}`;
}

async function storeRefreshToken(userId: string, tokenId: string): Promise<void> {
  await ensureRedisConnected();
  await redis.set(refreshKey(userId, tokenId), '1', 'EX', REFRESH_TTL_SECONDS);
}

async function issueTokens(user: Pick<PublicUser, 'id' | 'role'>) {
  const accessToken = signAccessToken(user.id, user.role);
  const { token: refreshToken, tokenId } = signRefreshToken(user.id);
  await storeRefreshToken(user.id, tokenId);
  return { accessToken, refreshToken };
}

export const authService = {
  async register(input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
  }) {
    if (input.role === UserRole.admin) {
      throw new ApiError(403, 'This role cannot be registered');
    }

    const [existingEmail, existingPhone] = await Promise.all([
      userRepository.findByEmail(input.email),
      userRepository.findByPhone(input.phone),
    ]);

    if (existingEmail) {
      throw new ApiError(409, 'Email already registered');
    }
    if (existingPhone) {
      throw new ApiError(409, 'Phone already registered');
    }

    const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_SALT_ROUNDS);
    let user;
    try {
      user = await userRepository.createUser({
        name: input.name,
        email: input.email,
        phone: input.phone,
        passwordHash,
        role: input.role,
      });
    } catch (err) {
      // The pre-checks above race with concurrent registrations; the unique
      // constraint is the real guard — map the violation to a friendly 409.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const target = Array.isArray(err.meta?.target)
          ? (err.meta.target as unknown[]).map(String)
          : [];
        if (target.includes('email')) {
          throw new ApiError(409, 'Email already registered');
        }
        if (target.includes('phone')) {
          throw new ApiError(409, 'Phone already registered');
        }
        throw new ApiError(409, 'Account already exists');
      }
      throw err;
    }

    const tokens = await issueTokens(user);
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
      ...tokens,
    };
  },

  async login(input: { email?: string; phone?: string; password: string }) {
    const user = await userRepository.findByEmailOrPhoneWithPassword(input.email, input.phone);
    if (!user) {
      throw new ApiError(401, 'Invalid credentials');
    }

    if (user.status === UserStatus.blocked) {
      throw new ApiError(403, 'Account is blocked');
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new ApiError(401, 'Invalid credentials');
    }

    const tokens = await issueTokens(user);
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
      ...tokens,
    };
  },

  async refresh(refreshToken: string) {
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw new ApiError(401, 'Invalid or expired refresh token');
    }

    await ensureRedisConnected();

    const key = refreshKey(payload.sub, payload.jti);
    const exists = await redis.get(key);
    if (!exists) {
      throw new ApiError(401, 'Invalid or expired refresh token');
    }

    const user = await userRepository.findAuthStateById(payload.sub);
    if (!user || user.status === UserStatus.blocked) {
      await redis.del(key);
      throw new ApiError(401, 'Unauthorized');
    }

    await redis.del(key);
    return issueTokens(user);
  },

  async logout(refreshToken: string): Promise<void> {
    try {
      const payload = verifyRefreshToken(refreshToken);
      await ensureRedisConnected();
      await redis.del(refreshKey(payload.sub, payload.jti));
    } catch {
      // Logout is idempotent even if token already expired
    }
  },
};
