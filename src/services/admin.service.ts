import { OrderStatus, UserStatus } from '@prisma/client';
import { adminRepository } from '../repositories/admin.repo';
import { ApiError } from '../utils/ApiError';
import { delCache } from '../utils/cache';
import { invalidateRestaurantCaches } from './restaurant.service';

export const adminService = {
  async listOrders(query: {
    status?: OrderStatus;
    restaurantId?: string;
    customerId?: string;
    page: number;
    limit: number;
  }) {
    const skip = (query.page - 1) * query.limit;
    const { items, total } = await adminRepository.findAllOrders(
      {
        status: query.status,
        restaurantId: query.restaurantId,
        customerId: query.customerId,
      },
      skip,
      query.limit
    );

    return {
      items,
      meta: { page: query.page, limit: query.limit, total },
    };
  },

  async updateUserStatus(targetUserId: string, adminUserId: string, status: UserStatus) {
    if (targetUserId === adminUserId) {
      throw new ApiError(400, 'Cannot change your own account status');
    }

    const updated = await adminRepository.updateUserStatus(targetUserId, status);
    if (!updated) {
      throw new ApiError(404, 'User not found');
    }
    void delCache(`auth:user:${targetUserId}`);
    return updated;
  },

  async approveRestaurant(restaurantId: string, isApproved: boolean) {
    const updated = await adminRepository.approveRestaurant(restaurantId, isApproved);
    if (!updated) {
      throw new ApiError(404, 'Restaurant not found');
    }

    await invalidateRestaurantCaches(restaurantId);
    return updated;
  },
};
