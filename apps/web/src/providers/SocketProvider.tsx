'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createSocket, type AppSocket } from '@/lib/socket/client';
import { getAccessToken, onAccessTokenChange } from '@/lib/auth/tokenStore';

const SocketContext = createContext<AppSocket | null>(null);

/** Exposes the live socket (or null when signed out). Reconnects when the access token rotates. */
export function SocketProvider({ children }: { children: ReactNode }) {
  const [socket, setSocket] = useState<AppSocket | null>(null);

  useEffect(() => {
    let current: AppSocket | null = null;

    const connect = (token: string | null) => {
      current?.disconnect();
      current = token ? createSocket(token) : null;
      setSocket(current);
    };

    connect(getAccessToken());
    const unsubscribe = onAccessTokenChange(connect);
    return () => {
      unsubscribe();
      current?.disconnect();
    };
  }, []);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

export function useSocket(): AppSocket | null {
  return useContext(SocketContext);
}
