import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';

export interface RestaurantFilterParams {
  category?: string;
  rating?: number;
  isOpen?: boolean;
  keyword?: string;
}

export const restaurantRepository = {
  async findManyPublic(filters: RestaurantFilterParams) {
    const where: Prisma.RestaurantWhereInput = {
      deletedAt: null,
      isApproved: true,
      ...(filters.isOpen !== undefined ? { isOpen: filters.isOpen } : {}),
      ...(filters.rating !== undefined ? { ratingAvg: { gte: filters.rating } } : {}),
      ...(filters.keyword
        ? {
            OR: [
              { name: { contains: filters.keyword, mode: 'insensitive' } },
              { description: { contains: filters.keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(filters.category
        ? {
            menuItems: {
              some: {
                categoryId: filters.category,
                deletedAt: null,
                isAvailable: true,
              },
            },
          }
        : {}),
    };

    return prisma.restaurant.findMany({
      where,
      select: {
        id: true,
        ownerId: true,
        name: true,
        description: true,
        address: true,
        lat: true,
        lng: true,
        openingTime: true,
        closingTime: true,
        isOpen: true,
        isApproved: true,
        ratingAvg: true,
      },
    });
  },

  async findById(id: string) {
    return prisma.restaurant.findFirst({
      where: { id, deletedAt: null },
    });
  },

  async create(data: Prisma.RestaurantUncheckedCreateInput) {
    return prisma.restaurant.create({ data });
  },

  async update(id: string, data: Prisma.RestaurantUncheckedUpdateInput) {
    return prisma.restaurant.update({ where: { id }, data });
  },
};
