import { OrderStatus, UserRole } from '@prisma/client';

type TransitionRule = Partial<Record<OrderStatus, readonly UserRole[]>>;

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, TransitionRule> = {
  [OrderStatus.PLACED]: {
    [OrderStatus.ACCEPTED]: [UserRole.owner, UserRole.admin],
    [OrderStatus.REJECTED]: [UserRole.owner, UserRole.admin],
    [OrderStatus.CANCELLED]: [UserRole.customer, UserRole.admin],
  },
  [OrderStatus.ACCEPTED]: {
    [OrderStatus.PREPARING]: [UserRole.owner, UserRole.admin],
    [OrderStatus.CANCELLED]: [UserRole.admin],
  },
  [OrderStatus.PREPARING]: {
    [OrderStatus.READY_FOR_PICKUP]: [UserRole.owner, UserRole.admin],
  },
  [OrderStatus.READY_FOR_PICKUP]: {},
  [OrderStatus.PICKED_UP]: {},
  [OrderStatus.DELIVERED]: {},
  [OrderStatus.CANCELLED]: {},
  [OrderStatus.REJECTED]: {},
};

export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  return Boolean(ALLOWED_ORDER_TRANSITIONS[from]?.[to]);
}

export function canRoleTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
  role: UserRole
): boolean {
  const allowedRoles = ALLOWED_ORDER_TRANSITIONS[from]?.[to];
  return Boolean(allowedRoles && allowedRoles.includes(role));
}
