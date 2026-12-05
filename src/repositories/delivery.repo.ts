import { DeliveryStatus, OrderStatus, PaymentMethod, PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { ApiError } from '../utils/ApiError';

export const deliveryRepository = {
  async findAvailableOrders(skip: number, take: number) {
    const where: Prisma.OrderWhereInput = {
      status: OrderStatus.READY_FOR_PICKUP,
      delivery: null,
    };

    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          restaurant: { select: { id: true, name: true, address: true, lat: true, lng: true } },
          address: { select: { id: true, addressLine: true, lat: true, lng: true } },
        },
        orderBy: { placedAt: 'asc' },
        skip,
        take,
      }),
      prisma.order.count({ where }),
    ]);

    return { items, total };
  },

  async acceptOrderTransaction(orderId: string, riderId: string) {
    try {
      return await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: orderId },
          select: { id: true, status: true },
        });
        if (!order) {
          throw new ApiError(404, 'Order not found');
        }
        if (order.status !== OrderStatus.READY_FOR_PICKUP) {
          throw new ApiError(409, 'Order is not ready for pickup');
        }

        const delivery = await tx.delivery.create({
          data: {
            orderId,
            riderId,
            status: DeliveryStatus.assigned,
          },
        });

        await tx.riderProfile.updateMany({
          where: { userId: riderId },
          data: { isAvailable: false },
        });

        return delivery;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ApiError(409, 'Order already assigned');
      }
      throw err;
    }
  },

  async findById(id: string) {
    return prisma.delivery.findUnique({
      where: { id },
      include: {
        order: {
          select: {
            id: true,
            status: true,
            customerId: true,
            restaurant: { select: { ownerId: true } },
          },
        },
      },
    });
  },

  async updateStatusTransaction(params: {
    deliveryId: string;
    orderId: string;
    riderId: string;
    fromStatus: DeliveryStatus;
    toStatus: DeliveryStatus;
  }) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.delivery.updateMany({
        where: { id: params.deliveryId, status: params.fromStatus },
        data: {
          status: params.toStatus,
          ...(params.toStatus === DeliveryStatus.delivered ? { deliveredAt: new Date() } : {}),
        },
      });

      if (updated.count === 0) {
        throw new ApiError(409, 'Delivery status changed concurrently');
      }

      await tx.order.update({
        where: { id: params.orderId },
        data: {
          status:
            params.toStatus === DeliveryStatus.picked_up
              ? OrderStatus.PICKED_UP
              : OrderStatus.DELIVERED,
        },
      });

      if (params.toStatus === DeliveryStatus.delivered) {
        await tx.payment.updateMany({
          where: {
            orderId: params.orderId,
            method: PaymentMethod.cod,
            status: PaymentStatus.pending,
          },
          data: { status: PaymentStatus.paid },
        });

        await tx.riderProfile.updateMany({
          where: { userId: params.riderId },
          data: { isAvailable: true },
        });
      }

      return tx.delivery.findUnique({ where: { id: params.deliveryId } });
    });
  },
};
