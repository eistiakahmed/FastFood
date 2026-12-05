import { prisma } from '../config/db';

export const riderRepository = {
  async findByUserId(userId: string) {
    return prisma.riderProfile.findUnique({ where: { userId } });
  },

  async updateProfile(
    userId: string,
    data: {
      isAvailable?: boolean;
      vehicleType?: string;
      currentLat?: number;
      currentLng?: number;
    }
  ) {
    return prisma.riderProfile.upsert({
      where: { userId },
      update: data,
      create: { userId, ...data },
    });
  },
};
