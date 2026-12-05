import { DiscountType } from '@prisma/client';

export interface PricedItem {
  unitPrice: number;
  quantity: number;
}

export interface PriceSummary {
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateCouponDiscount(
  subtotal: number,
  discountType: DiscountType,
  discountValue: number
): number {
  if (subtotal <= 0 || discountValue <= 0) return 0;
  if (discountType === DiscountType.percentage) {
    return roundMoney(Math.min(subtotal, (subtotal * discountValue) / 100));
  }
  return roundMoney(Math.min(subtotal, discountValue));
}

export function calculatePriceSummary(
  items: PricedItem[],
  deliveryFee: number,
  discount = 0
): PriceSummary {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  );
  const fee = items.length > 0 ? roundMoney(deliveryFee) : 0;
  const safeDiscount = roundMoney(Math.max(0, discount));
  const total = roundMoney(Math.max(0, subtotal + fee - safeDiscount));

  return {
    subtotal,
    deliveryFee: fee,
    discount: safeDiscount,
    total,
  };
}
