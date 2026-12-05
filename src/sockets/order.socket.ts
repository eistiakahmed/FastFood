import { DeliveryStatus, OrderStatus } from '@prisma/client';
import { getIO } from './index';

export function emitOrderNew(
  ownerId: string,
  payload: { orderId: string; restaurantId: string; total: number; placedAt: Date }
): void {
  getIO()?.to(`owner:${ownerId}`).emit('order:new', payload);
}

export function emitOrderStatus(
  customerId: string,
  payload: { orderId: string; status: OrderStatus; updatedAt: string }
): void {
  getIO()?.to(`user:${customerId}`).emit('order:status', payload);
}

export function emitDeliveryAvailable(payload: {
  orderId: string;
  restaurantId: string;
}): void {
  getIO()?.to('riders:online').emit('delivery:available', payload);
}

export function emitDeliveryStatus(
  customerId: string,
  ownerId: string,
  payload: { deliveryId: string; orderId: string; status: DeliveryStatus; updatedAt: string }
): void {
  getIO()?.to(`user:${customerId}`).to(`owner:${ownerId}`).emit('delivery:status', payload);
}
