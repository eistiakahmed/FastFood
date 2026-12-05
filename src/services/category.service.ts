import { categoryRepository } from '../repositories/category.repo';
import { ApiError } from '../utils/ApiError';

export const categoryService = {
  async listCategories() {
    return categoryRepository.findAll();
  },

  async createCategory(name: string) {
    const existing = await categoryRepository.findByName(name);
    if (existing) {
      throw new ApiError(409, 'Category already exists');
    }
    return categoryRepository.create(name);
  },
};
