import type http from 'http';
import { Server, type Socket } from 'socket.io';
import { UserRole, UserStatus } from '@prisma/client';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { userRepository } from '../repositories/user.repo';
import { verifyAccessToken } from '../utils/jwt';

let io: Server | null = null;

interface SocketUser {
  id: string;
  role: UserRole;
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
  });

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
    socket.join(`user:${user.id}`);

    if (user.role === UserRole.owner) {
      socket.join(`owner:${user.id}`);
    } else if (user.role === UserRole.rider) {
      socket.join('riders:online');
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
        io?.to(`user:${payload.customerId}`).emit('rider:location', {
          riderId: user.id,
          lat: payload.lat,
          lng: payload.lng,
          updatedAt: new Date().toISOString(),
        });
      }
    );

    logger.debug('Socket connected', { socketId: socket.id, userId: user.id, role: user.role });
  });

  return io;
}

export async function closeSocketServer(): Promise<void> {
  if (!io) return;
  await new Promise<void>((resolve) => {
    io!.close(() => resolve());
  });
  io = null;
}
