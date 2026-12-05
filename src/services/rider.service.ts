import { riderRepository } from '../repositories/rider.repo';
import { getIO } from '../sockets';

export const riderService = {
  async updateAvailability(
    userId: string,
    input: {
      isAvailable?: boolean;
      vehicleType?: string;
      currentLat?: number;
      currentLng?: number;
    }
  ) {
    const profile = await riderRepository.updateProfile(userId, input);

    if (input.isAvailable !== undefined) {
      const io = getIO();
      if (io) {
        if (input.isAvailable) {
          io.in(`user:${userId}`).socketsJoin('riders:online');
        } else {
          io.in(`user:${userId}`).socketsLeave('riders:online');
        }
      }
    }

    return profile;
  },
};
