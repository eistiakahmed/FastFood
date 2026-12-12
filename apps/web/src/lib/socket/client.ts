import { io, type Socket } from 'socket.io-client';
import { publicEnv } from '@/config/env';
import type { ClientToServerEvents, ServerToClientEvents } from './events';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createSocket(token: string): AppSocket {
  return io(publicEnv.NEXT_PUBLIC_SOCKET_URL, {
    auth: { token },
    transports: ['websocket'],
    reconnectionDelayMax: 10_000,
  });
}
