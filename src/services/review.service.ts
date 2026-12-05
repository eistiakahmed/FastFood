import { OrderStatus } from '@prisma/client';
import { orderRepository } from '../repositories/order.repo';
import { restaurantRepository } from '../repositories/restaurant.repo';
import { reviewRepository } from '../repositories/review.repo';
import { ApiError } from '../utils/ApiError';
import { invalidateRestaurantCaches } from './restaurant.service';

export const reviewService = {
  async createReview(
    orderId: string,
    customerId: string,
    input: { rating: number; comment?: string }
  ) {
    const order = await orderRepository.findByIdWithRelations(orderId);
    if (!order) {
      throw new ApiError(404, 'Order not found');
    }
    if (order.customerId !== customerId) {
      throw new ApiError(403, 'Access denied');
    }
    if (order.status !== OrderStatus.DELIVERED) {
      throw new ApiError(409, 'Only delivered orders can be reviewed');
    }

    const review = await reviewRepository.createAndRecalculateTransaction({
      orderId,
      customerId,
      restaurantId: order.restaurantId,
      rating: input.rating,
      comment: input.comment,
    });

    await invalidateRestaurantCaches(order.restaurantId);
    return review;
  },

  async listRestaurantReviews(restaurantId: string, query: { page: number; limit: number }) {
    const restaurant = await restaurantRepository.findById(restaurantId);
    if (!restaurant) {
      throw new ApiError(404, 'Restaurant not found');
    }

    const skip = (query.page - 1) * query.limit;
    const { items, total } = await reviewRepository.findByRestaurant(
      restaurantId,
      skip,
      query.limit
    );

    return {
      items,
      meta: { page: query.page, limit: query.limit, total },
    };
  },
};
