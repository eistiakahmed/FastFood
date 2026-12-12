import { NextResponse, type NextRequest } from 'next/server';
import {
  callBackend,
  clearSession,
  failure,
  sessionResponse,
  type BackendAuthData,
} from '@/lib/auth/bff';
import { REFRESH_COOKIE, ROLE_COOKIE, isUserRole } from '@/lib/auth/roles';

/** Exchanges the httpOnly refresh cookie for a fresh access token and rotates the cookie. */
export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const role = request.cookies.get(ROLE_COOKIE)?.value;
  if (!refreshToken || !isUserRole(role)) {
    return clearSession(failure(401, 'Not signed in') as NextResponse);
  }

  const { status, body } = await callBackend<BackendAuthData>('/auth/refresh', {
    method: 'POST',
    body: { refreshToken },
  });
  if (!body.success) {
    // Only drop the session when the token was actually rejected, not on a transient outage.
    const res = failure(status, body.message) as NextResponse;
    return status === 401 || status === 403 ? clearSession(res) : res;
  }
  return sessionResponse(200, body.data, role);
}
