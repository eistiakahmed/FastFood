import { DiscountType } from '@prisma/client';
import { env } from '../config/env';
import { cartRepository } from '../repositories/cart.repo';
import { couponRepository } from '../repositories/coupon.repo';
import { ApiError } from '../utils/ApiError';
import { calculateCouponDiscount, calculatePriceSummary } from '../utils/pricing';

export const couponService = {
  async createCoupon(input: {
    code: string;
    discountType: DiscountType;
    discountValue: number;
    expiresAt?: string;
    usageLimit?: number;
  }) {
    const existing = await couponRepository.findByCode(input.code);
    if (existing) {
      throw new ApiError(409, 'Coupon code already exists');
    }

    return couponRepository.create({
      code: input.code,
      discountType: input.discountType,
      discountValue: input.discountValue,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
      usageLimit: input.usageLimit,
    });
  },

  async validateCouponForCart(customerId: string, code: string) {
    const cart = await cartRepository.findCartWithItems(customerId);
    if (!cart || cart.items.length === 0) {
      throw new ApiError(400, 'Cart is empty');
    }

    const coupon = await couponRepository.findByCode(code);
    if (!coupon || (coupon.expiresAt && coupon.expiresAt <= new Date())) {
      throw new ApiError(422, 'Coupon is invalid or expired');
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new ApiError(422, 'Coupon usage limit reached');
    }

    const pricedItems = cart.items.map((i) => ({
      unitPrice: Number(i.menuItem.price),
      quantity: i.quantity,
    }));
    const base = calculatePriceSummary(pricedItems, env.DELIVERY_FEE, 0);
    const discount = calculateCouponDiscount(
      base.subtotal,
      coupon.discountType,
      Number(coupon.discountValue)
    );
    const summary = calculatePriceSummary(pricedItems, env.DELIVERY_FEE, discount);

    return {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: Number(coupon.discountValue),
      ...summary,
    };
  },
};
