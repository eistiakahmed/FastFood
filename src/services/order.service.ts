import { OrderStatus, PaymentMethod, UserRole } from '@prisma/client';
import { env } from '../config/env';
import { canRoleTransitionOrder, isValidOrderTransition } from '../constants/orderStatus';
import { orderRepository } from '../repositories/order.repo';
import { emitDeliveryAvailable, emitOrderNew, emitOrderStatus } from '../sockets/order.socket';
import { ApiError } from '../utils/ApiError';

export const orderService = {
  async placeOrder(
    customerId: string,
    input: {
      cartId: string;
      addressId: string;
      paymentMethod: PaymentMethod;
      couponCode?: string;
    }
  ) {
    const order = await orderRepository.placeOrderTransaction({
      customerId,
      cartId: input.cartId,
      addressId: input.addressId,
      paymentMethod: input.paymentMethod,
      couponCode: input.couponCode,
      deliveryFee: env.DELIVERY_FEE,
    });

    if (order.restaurant?.ownerId) {
      emitOrderNew(order.restaurant.ownerId, {
        orderId: order.id,
        restaurantId: order.restaurant.id,
        total: Number(order.total),
        placedAt: order.placedAt,
      });
    }

    return {
      orderId: order.id,
      status: order.status,
      restaurant: { id: order.restaurant.id, name: order.restaurant.name },
      items: order.items.map((i) => ({
        menuItemId: i.menuItemId,
        name: i.menuItem.name,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      })),
      subtotal: Number(order.subtotal),
      deliveryFee: Number(order.deliveryFee),
      discount: Number(order.discount),
      total: Number(order.total),
      payment: order.payment,
      placedAt: order.placedAt,
    };
  },

  async listOrders(
    requester: { id: string; role: UserRole },
    query: { status?: OrderStatus; page: number; limit: number }
  ) {
    const skip = (query.page - 1) * query.limit;
    const result =
      requester.role === UserRole.owner
        ? await orderRepository.findManyByOwner(requester.id, query.status, skip, query.limit)
        : await orderRepository.findManyByCustomer(requester.id, query.status, skip, query.limit);

    return {
      items: result.items,
      meta: { page: query.page, limit: query.limit, total: result.total },
    };
  },

  async getOrderById(id: string, requester: { id: string; role: UserRole }) {
    const order = await orderRepository.findByIdWithRelations(id);
    if (!order) {
      throw new ApiError(404, 'Order not found');
    }

    const isAllowed =
      requester.role === UserRole.admin ||
      (requester.role === UserRole.customer && order.customerId === requester.id) ||
      (requester.role === UserRole.owner && order.restaurant.ownerId === requester.id) ||
      (requester.role === UserRole.rider && order.delivery?.riderId === requester.id);

    if (!isAllowed) {
      throw new ApiError(403, 'Access denied');
    }

    return order;
  },

  async updateOrderStatus(
    id: string,
    requester: { id: string; role: UserRole },
    nextStatus: OrderStatus
  ) {
    const order = await orderRepository.findByIdWithRelations(id);
    if (!order) {
      throw new ApiError(404, 'Order not found');
    }

    if (!isValidOrderTransition(order.status, nextStatus)) {
      throw new ApiError(409, `Cannot move from ${order.status} to ${nextStatus}`);
    }

    if (!canRoleTransitionOrder(order.status, nextStatus, requester.role)) {
      throw new ApiError(403, 'Access denied');
    }

    if (requester.role === UserRole.customer && order.customerId !== requester.id) {
      throw new ApiError(403, 'Access denied');
    }
    if (requester.role === UserRole.owner && order.restaurant.ownerId !== requester.id) {
      throw new ApiError(403, 'You do not own this restaurant');
    }

    const shouldRefund =
      nextStatus === OrderStatus.CANCELLED || nextStatus === OrderStatus.REJECTED;

    const updated = await orderRepository.transitionStatusTransaction({
      orderId: id,
      fromStatus: order.status,
      toStatus: nextStatus,
      shouldRefund,
    });

    emitOrderStatus(order.customerId, {
      orderId: id,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });

    if (nextStatus === OrderStatus.READY_FOR_PICKUP) {
      emitDeliveryAvailable({ orderId: id, restaurantId: order.restaurantId });
    }

    return updated;
  },
};
