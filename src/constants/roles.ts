import { UserRole } from '@prisma/client';

export const ROLES = {
  CUSTOMER: UserRole.customer,
  OWNER: UserRole.owner,
  RIDER: UserRole.rider,
  ADMIN: UserRole.admin,
} as const;

export const REGISTERABLE_ROLES = [UserRole.customer, UserRole.owner, UserRole.rider] as const;
