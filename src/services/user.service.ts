import { userRepository, type PublicUser } from '../repositories/user.repo';
import { ApiError } from '../utils/ApiError';

export const userService = {
  async getMe(userId: string): Promise<PublicUser> {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }
    return user;
  },

  async updateMe(userId: string, input: { name?: string; phone?: string }): Promise<PublicUser> {
    if (input.phone) {
      const existing = await userRepository.findByPhone(input.phone);
      if (existing && existing.id !== userId) {
        throw new ApiError(409, 'Phone already registered');
      }
    }

    return userRepository.updateProfile(userId, input);
  },
};
