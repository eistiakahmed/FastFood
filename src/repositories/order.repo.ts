import { OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';
import { prisma } from '../config/db';
import { ApiError } from '../utils/ApiError';
import { calculateCouponDiscount, calculatePriceSummary } from '../utils/pricing';
import { couponRepository } from './coupon.repo';

export interface PlaceOrderInput {
  customerId: string;
  cartId: string;
  addressId: string;
  paymentMethod: PaymentMethod;
  couponCode?: string;
  deliveryFee: number;
}

export const orderRepository = {
  async placeOrderTransaction(input: PlaceOrderInput) {
    return prisma.$transaction(async (tx) => {
      // Lock the cart row so concurrent placements of the same cart serialize:
      // the loser re-reads the cart after the winner commits and sees it empty
      // (400) instead of creating a duplicate order (double charge).
      // (carts.id is TEXT — Prisma String ids are text columns, uuid() only
      // generates the default value — so no ::uuid cast on the parameter.)
      await tx.$queryRaw`SELECT id FROM carts WHERE id = ${input.cartId} FOR UPDATE`;

      const cart = await tx.cart.findFirst({
        where: { id: input.cartId, customerId: input.customerId },
        include: {
          restaurant: true,
          items: {
            include: { menuItem: true },
          },
        },
      });

      if (!cart) {
        throw new ApiError(404, 'Cart not found');
      }
      if (cart.items.length === 0 || !cart.restaurant) {
        throw new ApiError(400, 'Cart is empty');
      }

      const address = await tx.address.findFirst({
        where: { id: input.addressId, userId: input.customerId },
      });
      if (!address) {
        throw new ApiError(404, 'Address not found');
      }

      if (cart.restaurant.deletedAt || !cart.restaurant.isApproved || !cart.restaurant.isOpen) {
        throw new ApiError(409, 'Restaurant is currently closed');
      }

      for (const item of cart.items) {
        if (item.menuItem.deletedAt || !item.menuItem.isAvailable) {
          throw new ApiError(409, `${item.menuItem.name} is currently unavailable`);
        }
      }

      const pricedItems = cart.items.map((i) => ({
        unitPrice: Number(i.menuItem.price),
        quantity: i.quantity,
      }));
      const baseSummary = calculatePriceSummary(pricedItems, input.deliveryFee, 0);

      let couponId: string | undefined;
      let discount = 0;

      if (input.couponCode) {
        const coupon = await tx.coupon.findUnique({ where: { code: input.couponCode } });
        if (!coupon || (coupon.expiresAt && coupon.expiresAt <= new Date())) {
          throw new ApiError(422, 'Coupon is invalid or expired');
        }

        const updatedRows = await couponRepository.atomicIncrementUsage(tx, coupon.id);
        if (updatedRows === 0) {
          throw new ApiError(422, 'Coupon usage limit reached');
        }

        couponId = coupon.id;
        discount = calculateCouponDiscount(
          baseSummary.subtotal,
          coupon.discountType,
          Number(coupon.discountValue)
        );
      }

      const finalSummary = calculatePriceSummary(pricedItems, input.deliveryFee, discount);

      const order = await tx.order.create({
        data: {
          customerId: input.customerId,
          restaurantId: cart.restaurant.id,
          addressId: address.id,
          couponId,
          status: OrderStatus.PLACED,
          subtotal: finalSummary.subtotal,
          deliveryFee: finalSummary.deliveryFee,
          discount: finalSummary.discount,
          total: finalSummary.total,
          items: {
            create: cart.items.map((i) => ({
              menuItemId: i.menuItemId,
              quantity: i.quantity,
              unitPrice: Number(i.menuItem.price),
            })),
          },
          payment: {
            create: {
              method: input.paymentMethod,
              status: PaymentStatus.pending,
              amount: finalSummary.total,
            },
          },
        },
        include: {
          restaurant: { select: { id: true, name: true, ownerId: true } },
          items: {
            include: { menuItem: { select: { id: true, name: true } } },
          },
          payment: { select: { method: true, status: true } },
        },
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({ where: { id: cart.id }, data: { restaurantId: null } });

      return order;
    });
  },

  async findManyByCustomer(
    customerId: string,
    status: OrderStatus | undefined,
    skip: number,
    take: number
  ) {
    const where = { customerId, ...(status ? { status } : {}) };
    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          restaurant: { select: { id: true, name: true } },
          payment: { select: { method: true, status: true } },
        },
        orderBy: { placedAt: 'desc' },
        skip,
        take,
      }),
      prisma.order.count({ where }),
    ]);
    return { items, total };
  },

  async findManyByOwner(
    ownerId: string,
    status: OrderStatus | undefined,
    skip: number,
    take: number
  ) {
    const where = {
      restaurant: { ownerId },
      ...(status ? { status } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          restaurant: { select: { id: true, name: true } },
          customer: { select: { id: true, name: true, phone: true } },
          payment: { select: { method: true, status: true } },
        },
        orderBy: { placedAt: 'desc' },
        skip,
        take,
      }),
      prisma.order.count({ where }),
    ]);
    return { items, total };
  },

  async findByIdWithRelations(id: string) {
    return prisma.order.findUnique({
      where: { id },
      include: {
        restaurant: { select: { id: true, name: true, ownerId: true } },
        address: true,
        items: {
          include: { menuItem: { select: { id: true, name: true } } },
        },
        payment: true,
        delivery: { select: { id: true, riderId: true, status: true } },
      },
    });
  },

  async transitionStatusTransaction(params: {
    orderId: string;
    fromStatus: OrderStatus;
    toStatus: OrderStatus;
    shouldRefund: boolean;
  }) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: params.orderId, status: params.fromStatus },
        data: { status: params.toStatus },
      });

      if (updated.count === 0) {
        throw new ApiError(409, 'Order status changed concurrently');
      }

      if (params.shouldRefund) {
        await tx.payment.updateMany({
          where: { orderId: params.orderId, status: PaymentStatus.paid },
          data: { status: PaymentStatus.refunded },
        });
      }

      return tx.order.findUnique({
        where: { id: params.orderId },
        include: {
          payment: { select: { method: true, status: true } },
        },
      });
    });
  },
};
