import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';

export const menuItemRepository = {
  async findByRestaurant(restaurantId: string) {
    return prisma.menuItem.findMany({
      where: { restaurantId, deletedAt: null },
      include: {
        category: { select: { id: true, name: true } },
      },
      orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
    });
  },

  async findByIdWithRestaurant(id: string) {
    return prisma.menuItem.findFirst({
      where: { id, deletedAt: null },
      include: {
        restaurant: { select: { id: true, ownerId: true, deletedAt: true } },
      },
    });
  },

  async create(data: Prisma.MenuItemUncheckedCreateInput) {
    return prisma.menuItem.create({
      data,
      include: { category: { select: { id: true, name: true } } },
    });
  },

  async update(id: string, data: Prisma.MenuItemUncheckedUpdateInput) {
    return prisma.menuItem.update({
      where: { id },
      data,
      include: { category: { select: { id: true, name: true } } },
    });
  },

  async softDelete(id: string) {
    return prisma.menuItem.update({
      where: { id },
      data: { deletedAt: new Date(), isAvailable: false },
    });
  },
};
