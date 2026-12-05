import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { ApiError } from '../utils/ApiError';

export const reviewRepository = {
  async createAndRecalculateTransaction(params: {
    orderId: string;
    customerId: string;
    restaurantId: string;
    rating: number;
    comment?: string;
  }) {
    try {
      return await prisma.$transaction(async (tx) => {
        const review = await tx.review.create({
          data: {
            orderId: params.orderId,
            customerId: params.customerId,
            restaurantId: params.restaurantId,
            rating: params.rating,
            comment: params.comment,
          },
        });

        const agg = await tx.review.aggregate({
          where: { restaurantId: params.restaurantId },
          _avg: { rating: true },
        });

        const avg = Number((agg._avg.rating ?? params.rating).toFixed(1));
        await tx.restaurant.update({
          where: { id: params.restaurantId },
          data: { ratingAvg: avg },
        });

        return review;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ApiError(409, 'Order has already been reviewed');
      }
      throw err;
    }
  },

  async findByRestaurant(restaurantId: string, skip: number, take: number) {
    const where = { restaurantId };
    const [items, total] = await Promise.all([
      prisma.review.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.review.count({ where }),
    ]);

    return { items, total };
  },
};
