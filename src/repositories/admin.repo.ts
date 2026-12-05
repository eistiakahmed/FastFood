import { OrderStatus, Prisma, UserStatus } from '@prisma/client';
import { prisma } from '../config/db';

export const adminRepository = {
  async findAllOrders(
    filters: { status?: OrderStatus; restaurantId?: string; customerId?: string },
    skip: number,
    take: number
  ) {
    const where: Prisma.OrderWhereInput = {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.restaurantId ? { restaurantId: filters.restaurantId } : {}),
      ...(filters.customerId ? { customerId: filters.customerId } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, email: true } },
          restaurant: { select: { id: true, name: true } },
          payment: { select: { method: true, status: true } },
          delivery: { select: { id: true, riderId: true, status: true } },
        },
        orderBy: { placedAt: 'desc' },
        skip,
        take,
      }),
      prisma.order.count({ where }),
    ]);

    return { items, total };
  },

  async updateUserStatus(userId: string, status: UserStatus) {
    const existing = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!existing) return null;

    return prisma.user.update({
      where: { id: userId },
      data: { status },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        status: true,
      },
    });
  },

  async approveRestaurant(restaurantId: string, isApproved: boolean) {
    const existing = await prisma.restaurant.findFirst({
      where: { id: restaurantId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) return null;

    return prisma.restaurant.update({
      where: { id: restaurantId },
      data: { isApproved },
    });
  },
};
