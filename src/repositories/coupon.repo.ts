import { DiscountType, Prisma } from '@prisma/client';
import { prisma } from '../config/db';

export const couponRepository = {
  async findByCode(code: string) {
    return prisma.coupon.findUnique({ where: { code } });
  },

  async create(data: {
    code: string;
    discountType: DiscountType;
    discountValue: number;
    expiresAt?: Date;
    usageLimit?: number;
  }) {
    return prisma.coupon.create({ data });
  },

  async atomicIncrementUsage(tx: Prisma.TransactionClient, couponId: string): Promise<number> {
    return tx.$executeRaw`
      UPDATE coupons
      SET used_count = used_count + 1
      WHERE id = ${couponId}
        AND (usage_limit IS NULL OR used_count < usage_limit)
    `;
  },
};
