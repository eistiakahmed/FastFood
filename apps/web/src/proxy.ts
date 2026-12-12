import { NextResponse, type NextRequest } from 'next/server';
import {
  AUTH_PAGES,
  REFRESH_COOKIE,
  ROLE_COOKIE,
  ROLE_HOME,
  isUserRole,
  matchProtectedPrefix,
} from '@/lib/auth/roles';

/**
 * Next 16 "proxy" (formerly middleware): optimistic, cookie-based route gating so users
 * never see a flash of a page they cannot use. It is NOT a security boundary; the backend
 * enforces authentication and roles on every API call.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(REFRESH_COOKIE)?.value);
  const roleCookie = request.cookies.get(ROLE_COOKIE)?.value;
  const role = isUserRole(roleCookie) ? roleCookie : null;

  const requiredRole = matchProtectedPrefix(pathname);
  if (requiredRole) {
    if (!hasSession || !role) {
      const url = new URL('/login', request.url);
      url.searchParams.set('next', `${pathname}${search}`);
      return NextResponse.redirect(url);
    }
    if (role !== requiredRole) {
      return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
    }
  }

  if (hasSession && role && (AUTH_PAGES as readonly string[]).includes(pathname)) {
    return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
