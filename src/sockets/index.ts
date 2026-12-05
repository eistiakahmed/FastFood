import type http from 'http';
import { Server, type Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { UserRole, UserStatus } from '@prisma/client';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { deliveryRepository } from '../repositories/delivery.repo';
import { riderRepository } from '../repositories/rider.repo';
import { userRepository } from '../repositories/user.repo';
import { verifyAccessToken } from '../utils/jwt';

// Horizontal scaling: socket rooms fan out across ALL API replicas through the
// Redis adapter (nginx `ip_hash` provides the sticky sessions socket.io's
// long-polling fallback needs — see infra/nginx/nginx.conf).
let io: Server | null = null;
let adapterPub: Redis | null = null;
let adapterSub: Redis | null = null;

interface SocketUser {
  id: string;
  role: UserRole;
}

interface LocationGuard {
  customerId: string;
  checkedAt: number;
}

function extractToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.startsWith('Bearer ') ? authToken.slice(7).trim() : authToken.trim();
  }
  const header = socket.handshake.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

export function getIO(): Server | null {
  return io;
}

export function initSocketServer(httpServer: http.Server): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    },
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      // Re-run JWT + blocked-user check on recovery so blocked users cannot resume
      skipMiddlewares: false,
    },
  });

  // Bypassed under test so unit socket tests stay Redis-free (mirrors the
  // rate-limit middleware's test bypass).
  if (env.NODE_ENV !== 'test') {
    adapterPub = new Redis(env.REDIS_URL);
    adapterSub = adapterPub.duplicate();
    adapterPub.on('error', (err: Error) => logger.warn('Redis pub error', { message: err.message }));
    adapterSub.on('error', (err: Error) => logger.warn('Redis sub error', { message: err.message }));
    io.adapter(createAdapter(adapterPub, adapterSub));
  }

  io.use(async (socket, next) => {
    try {
      const token = extractToken(socket);
      if (!token) {
        return next(new Error('Unauthorized'));
      }

      const payload = verifyAccessToken(token);
      const user = await userRepository.findAuthStateById(payload.sub);
      if (!user || user.status === UserStatus.blocked) {
        return next(new Error('Unauthorized'));
      }

      socket.data.user = { id: user.id, role: user.role } satisfies SocketUser;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as SocketUser;

    if (!socket.recovered) {
      socket.join(`user:${user.id}`);

      if (user.role === UserRole.owner) {
        socket.join(`owner:${user.id}`);
      } else if (user.role === UserRole.rider) {
        void riderRepository
          .findByUserId(user.id)
          .then((profile) => {
            if (profile?.isAvailable) {
              socket.join('riders:online');
            }
          })
          .catch(() => undefined);
      }
    }

    socket.on(
      'rider:location',
      (payload: { customerId?: string; lat?: number; lng?: number }) => {
        if (
          user.role !== UserRole.rider ||
          !payload?.customerId ||
          typeof payload.lat !== 'number' ||
          typeof payload.lng !== 'number'
        ) {
          return;
        }
        void relayRiderLocation(socket, user.id, {
          customerId: payload.customerId,
          lat: payload.lat,
          lng: payload.lng,
        }).catch(() => undefined);
      }
    );

    logger.debug('Socket connected', { socketId: socket.id, userId: user.id, role: user.role });
  });

  return io;
}

async function relayRiderLocation(
  socket: Socket,
  riderId: string,
  payload: { customerId: string; lat: number; lng: number }
): Promise<void> {
  // Location streams are high-frequency; relaying at most every 2s is plenty
  // and keeps the assignment check from being a per-message DB hit.
  const now = Date.now();
  const lastEmit = (socket.data.lastLocationEmit as number | undefined) ?? 0;
  if (now - lastEmit < 2000) return;
  socket.data.lastLocationEmit = now;

  // Authorization: a rider may only stream coordinates to a customer whose
  // order they are ACTIVELY assigned to (delivery lookup, cached 5s per socket).
  const guard = socket.data.locationGuard as LocationGuard | undefined;
  let allowedCustomerId: string | null =
    guard && guard.customerId === payload.customerId && now - guard.checkedAt < 5000
      ? guard.customerId
      : null;

  if (!allowedCustomerId) {
    const active = await deliveryRepository.findActiveForRider(riderId);
    const customerId = active?.order.customerId ?? null;
    if (customerId) {
      socket.data.locationGuard = { customerId, checkedAt: now };
    }
    allowedCustomerId = customerId;
  }

  if (allowedCustomerId !== payload.customerId) {
    logger.warn('rider:location rejected: rider not assigned to this customer', {
      riderId,
      customerId: payload.customerId,
    });
    return;
  }

  io?.to(`user:${payload.customerId}`).emit('rider:location', {
    riderId,
    lat: payload.lat,
    lng: payload.lng,
    updatedAt: new Date().toISOString(),
  });
}

export async function closeSocketServer(): Promise<void> {
  if (adapterPub || adapterSub) {
    await Promise.allSettled([adapterPub?.quit(), adapterSub?.quit()]);
    adapterPub = null;
    adapterSub = null;
  }
  if (!io) return;
  await new Promise<void>((resolve) => {
    io!.close(() => resolve());
  });
  io = null;
}
