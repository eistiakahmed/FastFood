import { DeliveryStatus } from '@prisma/client';
import { deliveryRepository } from '../repositories/delivery.repo';
import { riderRepository } from '../repositories/rider.repo';
import { ApiError } from '../utils/ApiError';

const ALLOWED_DELIVERY_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  [DeliveryStatus.assigned]: [DeliveryStatus.picked_up],
  [DeliveryStatus.picked_up]: [DeliveryStatus.delivered],
  [DeliveryStatus.delivered]: [],
};

export const deliveryService = {
  async listAvailable(query: { page: number; limit: number }) {
    const skip = (query.page - 1) * query.limit;
    const { items, total } = await deliveryRepository.findAvailableOrders(skip, query.limit);
    return {
      items,
      meta: { page: query.page, limit: query.limit, total },
    };
  },

  async acceptOrder(orderId: string, riderId: string) {
    const profile = await riderRepository.findByUserId(riderId);
    if (!profile || !profile.isAvailable) {
      throw new ApiError(409, 'Rider must be available to accept a delivery');
    }

    return deliveryRepository.acceptOrderTransaction(orderId, riderId);
  },

  async updateStatus(deliveryId: string, riderId: string, nextStatus: DeliveryStatus) {
    const delivery = await deliveryRepository.findById(deliveryId);
    if (!delivery) {
      throw new ApiError(404, 'Delivery not found');
    }
    if (delivery.riderId !== riderId) {
      throw new ApiError(403, 'You are not assigned to this delivery');
    }

    const allowed = ALLOWED_DELIVERY_TRANSITIONS[delivery.status];
    if (!allowed.includes(nextStatus)) {
      throw new ApiError(409, `Cannot move from ${delivery.status} to ${nextStatus}`);
    }

    const updated = await deliveryRepository.updateStatusTransaction({
      deliveryId,
      orderId: delivery.orderId,
      riderId,
      fromStatus: delivery.status,
      toStatus: nextStatus,
    });

    return {
      deliveryId: updated!.id,
      orderId: updated!.orderId,
      status: updated!.status,
      deliveredAt: updated!.deliveredAt,
      updatedAt: new Date().toISOString(),
    };
  },
};
