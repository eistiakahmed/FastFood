import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';

export interface RestaurantFilterParams {
  category?: string;
  rating?: number;
  isOpen?: boolean;
  keyword?: string;
  bounds?: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  };
}

export interface RestaurantQueryOptions extends RestaurantFilterParams {
  orderBy?: Prisma.RestaurantOrderByWithRelationInput;
  skip?: number;
  take?: number;
}

function buildPublicWhere(filters: RestaurantFilterParams): Prisma.RestaurantWhereInput {
  return {
    deletedAt: null,
    isApproved: true,
    ...(filters.isOpen !== undefined ? { isOpen: filters.isOpen } : {}),
    ...(filters.rating !== undefined ? { ratingAvg: { gte: filters.rating } } : {}),
    ...(filters.bounds
      ? {
          lat: { gte: filters.bounds.minLat, lte: filters.bounds.maxLat },
          lng: { gte: filters.bounds.minLng, lte: filters.bounds.maxLng },
        }
      : {}),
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
}

export const restaurantRepository = {
  async findManyPublic(options: RestaurantQueryOptions) {
    return prisma.restaurant.findMany({
      where: buildPublicWhere(options),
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
      ...(options.orderBy ? { orderBy: options.orderBy } : {}),
      ...(options.skip !== undefined ? { skip: options.skip } : {}),
      ...(options.take !== undefined ? { take: options.take } : {}),
    });
  },

  async countPublic(filters: RestaurantFilterParams): Promise<number> {
    return prisma.restaurant.count({ where: buildPublicWhere(filters) });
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
