import { describe, expect, it } from 'vitest';
import { ROLE_HOME, isUserRole, matchProtectedPrefix } from './roles';

describe('matchProtectedPrefix', () => {
  it('maps protected paths to their role', () => {
    expect(matchProtectedPrefix('/cart')).toBe('customer');
    expect(matchProtectedPrefix('/orders/abc')).toBe('customer');
    expect(matchProtectedPrefix('/owner/menu')).toBe('owner');
    expect(matchProtectedPrefix('/rider')).toBe('rider');
    expect(matchProtectedPrefix('/admin/users')).toBe('admin');
  });

  it('leaves public paths open and avoids prefix false-positives', () => {
    expect(matchProtectedPrefix('/')).toBeNull();
    expect(matchProtectedPrefix('/restaurants/1')).toBeNull();
    expect(matchProtectedPrefix('/ordersearch')).toBeNull();
    expect(matchProtectedPrefix('/administrator')).toBeNull();
  });
});

describe('isUserRole / ROLE_HOME', () => {
  it('validates roles and has a home for each', () => {
    expect(isUserRole('rider')).toBe(true);
    expect(isUserRole('hacker')).toBe(false);
    expect(isUserRole(undefined)).toBe(false);
    expect(Object.keys(ROLE_HOME).sort()).toEqual(['admin', 'customer', 'owner', 'rider']);
  });
});
