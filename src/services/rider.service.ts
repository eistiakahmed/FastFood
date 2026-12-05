import { riderRepository } from '../repositories/rider.repo';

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
    return riderRepository.updateProfile(userId, input);
  },
};
