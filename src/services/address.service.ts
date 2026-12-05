import { addressRepository } from '../repositories/address.repo';

export const addressService = {
  async listAddresses(userId: string) {
    return addressRepository.findByUser(userId);
  },

  async createAddress(
    userId: string,
    input: {
      label?: string;
      addressLine: string;
      lat?: number;
      lng?: number;
      isDefault: boolean;
    }
  ) {
    return addressRepository.createForUser(userId, input);
  },
};
