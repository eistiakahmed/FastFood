import { NextResponse, type NextRequest } from 'next/server';
import { callBackend, clearSession } from '@/lib/auth/bff';
import { REFRESH_COOKIE } from '@/lib/auth/roles';

/** Revokes the refresh token on the backend (best effort) and always clears local cookies. */
export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const accessToken = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');

  if (refreshToken && accessToken) {
    await callBackend('/auth/logout', { method: 'POST', body: { refreshToken }, accessToken });
  }
  return clearSession(NextResponse.json({ success: true, data: null }));
}
