import 'server-only';
import { NextResponse } from 'next/server';
import { serverEnv } from '@/config/env.server';
import {
  REFRESH_COOKIE,
  ROLE_COOKIE,
  SESSION_MAX_AGE_SECONDS,
} from '@/lib/auth/roles';
import type { ApiEnvelope, AuthUser } from '@/lib/api/types';

const isProd = process.env.NODE_ENV === 'production';

const cookieBase = {
  httpOnly: true,
  secure: isProd,
  sameSite: 'lax' as const,
  path: '/',
};

export interface BackendAuthData {
  user?: AuthUser;
  accessToken: string;
  refreshToken: string;
}

export async function callBackend<T>(
  path: string,
  init: { method: 'POST'; body: unknown; accessToken?: string }
): Promise<{ status: number; body: ApiEnvelope<T> }> {
  try {
    const res = await fetch(`${serverEnv.apiUrl}${path}`, {
      method: init.method,
      headers: {
        'Content-Type': 'application/json',
        ...(init.accessToken ? { Authorization: `Bearer ${init.accessToken}` } : {}),
      },
      body: JSON.stringify(init.body),
      cache: 'no-store',
    });
    const body = (await res.json()) as ApiEnvelope<T>;
    return { status: res.status, body };
  } catch {
    return {
      status: 502,
      body: { success: false, message: 'Authentication service is unavailable.' },
    };
  }
}

/** Sets session cookies and returns only browser-safe data (never the refresh token). */
export function sessionResponse(status: number, data: BackendAuthData, role: string) {
  const res = NextResponse.json(
    { success: true, data: { accessToken: data.accessToken, user: data.user ?? null } },
    { status }
  );
  res.cookies.set(REFRESH_COOKIE, data.refreshToken, {
    ...cookieBase,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  res.cookies.set(ROLE_COOKIE, role, { ...cookieBase, maxAge: SESSION_MAX_AGE_SECONDS });
  return res;
}

export function clearSession(res: NextResponse): NextResponse {
  res.cookies.set(REFRESH_COOKIE, '', { ...cookieBase, maxAge: 0 });
  res.cookies.set(ROLE_COOKIE, '', { ...cookieBase, maxAge: 0 });
  return res;
}

export function failure(status: number, message: string, errors?: unknown) {
  return NextResponse.json({ success: false, message, ...(errors ? { errors } : {}) }, { status });
}
