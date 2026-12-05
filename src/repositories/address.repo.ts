import { prisma } from '../config/db';

export const addressRepository = {
  async findByUser(userId: string) {
    return prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }],
    });
  },

  async createForUser(
    userId: string,
    data: {
      label?: string;
      addressLine: string;
      lat?: number;
      lng?: number;
      isDefault: boolean;
    }
  ) {
    return prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: data.label,
          addressLine: data.addressLine,
          lat: data.lat,
          lng: data.lng,
          isDefault: data.isDefault,
        },
      });
    });
  },
};
