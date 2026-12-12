import type { UserRole } from '@/lib/api/types';

/** Where each role lands after login, and which URL prefixes it may use. */
export const ROLE_HOME: Record<UserRole, string> = {
  customer: '/restaurants',
  owner: '/owner',
  rider: '/rider',
  admin: '/admin',
};

/** Path prefix → the single role allowed to use it. Backend remains the authority. */
export const PROTECTED_PREFIXES: ReadonlyArray<{ prefix: string; role: UserRole }> = [
  { prefix: '/cart', role: 'customer' },
  { prefix: '/checkout', role: 'customer' },
  { prefix: '/orders', role: 'customer' },
  { prefix: '/profile', role: 'customer' },
  { prefix: '/owner', role: 'owner' },
  { prefix: '/rider', role: 'rider' },
  { prefix: '/admin', role: 'admin' },
];

export const AUTH_PAGES = ['/login', '/register'] as const;

export const REFRESH_COOKIE = 'fn_rt';
export const ROLE_COOKIE = 'fn_role';
/** Matches backend JWT_REFRESH_EXPIRES default (7d). */
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const USER_ROLES: readonly UserRole[] = ['customer', 'owner', 'rider', 'admin'];

export function isUserRole(value: string | undefined): value is UserRole {
  return value !== undefined && (USER_ROLES as readonly string[]).includes(value);
}

export function matchProtectedPrefix(pathname: string): UserRole | null {
  const hit = PROTECTED_PREFIXES.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return hit ? hit.role : null;
}
