import { DiscountType, OrderStatus, PaymentMethod } from '@prisma/client';
import { z } from 'zod';

export const orderIdParamSchema = {
  params: z.object({
    id: z.string().uuid('Invalid order ID'),
  }),
};

export const placeOrderSchema = {
  body: z.object({
    cartId: z.string().uuid('Invalid cartId'),
    addressId: z.string().uuid('Invalid addressId'),
    paymentMethod: z.nativeEnum(PaymentMethod),
    couponCode: z.string().trim().min(2).max(40).toUpperCase().optional(),
  }),
};

export const listOrdersSchema = {
  query: z.object({
    status: z.nativeEnum(OrderStatus).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

export const updateOrderStatusSchema = {
  params: orderIdParamSchema.params,
  body: z.object({
    status: z.nativeEnum(OrderStatus),
  }),
};

export const createCouponSchema = {
  body: z
    .object({
      code: z.string().trim().min(3).max(40).toUpperCase(),
      discountType: z.nativeEnum(DiscountType),
      discountValue: z.number().positive('Discount value must be positive'),
      expiresAt: z.string().datetime().optional(),
      usageLimit: z.number().int().positive().optional(),
    })
    .refine(
      (b) => b.discountType !== DiscountType.percentage || b.discountValue <= 100,
      {
        message: 'Percentage discount cannot exceed 100',
        path: ['discountValue'],
      }
    ),
};

export const validateCouponSchema = {
  body: z.object({
    code: z.string().trim().min(2).max(40).toUpperCase(),
  }),
};
