import { UserRole } from '@prisma/client';
import { categoryRepository } from '../repositories/category.repo';
import { menuItemRepository } from '../repositories/menuItem.repo';
import { restaurantRepository } from '../repositories/restaurant.repo';
import { ApiError } from '../utils/ApiError';
import { getCache, setCache, singleFlight } from '../utils/cache';
import { invalidateRestaurantCaches } from './restaurant.service';

const MENU_CACHE_TTL = 120;

export interface MenuCategoryGroup {
  categoryId: string;
  categoryName: string;
  items: Array<{
    id: string;
    name: string;
    description: string | null;
    price: number;
    isAvailable: boolean;
    imageUrl: string | null;
  }>;
}

export const menuItemService = {
  async getMenuByRestaurant(restaurantId: string, requester: { id: string; role: UserRole }) {
    const restaurant = await restaurantRepository.findById(restaurantId);
    if (!restaurant) {
      throw new ApiError(404, 'Restaurant not found');
    }
    if (
      !restaurant.isApproved &&
      requester.role !== UserRole.admin &&
      restaurant.ownerId !== requester.id
    ) {
      throw new ApiError(404, 'Restaurant not found');
    }

    const isOwner = restaurant.ownerId === requester.id;
    const cacheKey = `restaurant:${restaurantId}:menu`;
    if (!isOwner) {
      const cached = await getCache<MenuCategoryGroup[]>(cacheKey);
      if (cached) return cached;
    }

    const loadMenu = async () => {
      const items = await menuItemRepository.findByRestaurant(restaurantId);
      const grouped = new Map<string, MenuCategoryGroup>();

      for (const item of items) {
        if (!item.isAvailable && !isOwner) continue;
        let group = grouped.get(item.category.id);
        if (!group) {
          group = {
            categoryId: item.category.id,
            categoryName: item.category.name,
            items: [],
          };
          grouped.set(item.category.id, group);
        }
        group.items.push({
          id: item.id,
          name: item.name,
          description: item.description,
          price: Number(item.price),
          isAvailable: item.isAvailable,
          imageUrl: item.imageUrl,
        });
      }

      const result = Array.from(grouped.values());
      if (!isOwner) {
        await setCache(cacheKey, result, MENU_CACHE_TTL);
      }
      return result;
    };

    return isOwner ? loadMenu() : singleFlight(cacheKey, loadMenu);
  },

  async addMenuItem(
    restaurantId: string,
    ownerId: string,
    input: {
      categoryId: string;
      name: string;
      description?: string;
      price: number;
      isAvailable: boolean;
      imageUrl?: string;
    }
  ) {
    const restaurant = await restaurantRepository.findById(restaurantId);
    if (!restaurant) {
      throw new ApiError(404, 'Restaurant not found');
    }
    if (restaurant.ownerId !== ownerId) {
      throw new ApiError(403, 'You do not own this restaurant');
    }

    const category = await categoryRepository.findById(input.categoryId);
    if (!category) {
      throw new ApiError(404, 'Category not found');
    }

    const item = await menuItemRepository.create({
      restaurantId,
      categoryId: input.categoryId,
      name: input.name,
      description: input.description,
      price: input.price,
      isAvailable: input.isAvailable,
      imageUrl: input.imageUrl,
    });

    await invalidateRestaurantCaches(restaurantId);
    return item;
  },

  async updateMenuItem(
    id: string,
    ownerId: string,
    input: {
      categoryId?: string;
      name?: string;
      description?: string;
      price?: number;
      isAvailable?: boolean;
      imageUrl?: string | null;
    }
  ) {
    const existing = await menuItemRepository.findByIdWithRestaurant(id);
    if (!existing || existing.restaurant.deletedAt) {
      throw new ApiError(404, 'Menu item not found');
    }
    if (existing.restaurant.ownerId !== ownerId) {
      throw new ApiError(403, 'You do not own this restaurant');
    }

    if (input.categoryId) {
      const category = await categoryRepository.findById(input.categoryId);
      if (!category) {
        throw new ApiError(404, 'Category not found');
      }
    }

    const updated = await menuItemRepository.update(id, input);
    await invalidateRestaurantCaches(existing.restaurantId);
    return updated;
  },

  async deleteMenuItem(id: string, ownerId: string): Promise<void> {
    const existing = await menuItemRepository.findByIdWithRestaurant(id);
    if (!existing || existing.restaurant.deletedAt) {
      throw new ApiError(404, 'Menu item not found');
    }
    if (existing.restaurant.ownerId !== ownerId) {
      throw new ApiError(403, 'You do not own this restaurant');
    }

    await menuItemRepository.softDelete(id);
    await invalidateRestaurantCaches(existing.restaurantId);
  },
};
