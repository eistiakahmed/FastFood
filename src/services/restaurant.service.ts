import { UserRole } from '@prisma/client';
import { restaurantRepository } from '../repositories/restaurant.repo';
import { ApiError } from '../utils/ApiError';
import {
  bumpCacheVersion,
  delCache,
  getCache,
  getCacheVersion,
  hashKey,
  setCache,
  singleFlight,
} from '../utils/cache';

const LIST_CACHE_TTL = 60;
const LIST_CACHE_PREFIX = 'restaurants:list:';
const LIST_VERSION_KEY = 'restaurants:list:version';

function toTimeDate(timeStr?: string): Date | undefined {
  if (!timeStr) return undefined;
  const normalized = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  return new Date(`1970-01-01T${normalized}Z`);
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface ListRestaurantsQuery {
  category?: string;
  rating?: number;
  isOpen?: boolean;
  lat?: number;
  lng?: number;
  radius: number;
  keyword?: string;
  sort: 'rating' | 'distance' | 'name';
  page: number;
  limit: number;
}

export async function invalidateRestaurantCaches(restaurantId?: string): Promise<void> {
  // O(1) version bump + non-blocking cleanup so HTTP writes never stall on Redis SCAN
  void Promise.allSettled([
    bumpCacheVersion(LIST_VERSION_KEY),
    ...(restaurantId ? [delCache(`restaurant:${restaurantId}:menu`)] : []),
  ]);
}

export const restaurantService = {
  async listRestaurants(query: ListRestaurantsQuery) {
    const version = await getCacheVersion(LIST_VERSION_KEY);
    const cacheKey = `${LIST_CACHE_PREFIX}v${version}:${hashKey(query)}`;
    const cached = await getCache<{
      items: unknown[];
      meta: { page: number; limit: number; total: number };
    }>(cacheKey);
    if (cached) return cached;

    return singleFlight(cacheKey, async () => {
      const hasCoords = query.lat !== undefined && query.lng !== undefined;
      const bounds = hasCoords
        ? (() => {
            const dLat = query.radius / 111.0;
            const dLng =
              query.radius / (111.0 * Math.max(0.1, Math.cos((query.lat! * Math.PI) / 180)));
            return {
              minLat: query.lat! - dLat,
              maxLat: query.lat! + dLat,
              minLng: query.lng! - dLng,
              maxLng: query.lng! + dLng,
            };
          })()
        : undefined;

      const baseFilters = {
        category: query.category,
        rating: query.rating,
        isOpen: query.isOpen,
        keyword: query.keyword,
        bounds,
      };

      // When no distance calculation is needed, let PostgreSQL paginate and sort directly.
      if (!hasCoords) {
        const skip = (query.page - 1) * query.limit;
        const orderBy =
          query.sort === 'name' ? { name: 'asc' as const } : { ratingAvg: 'desc' as const };
        const [rows, total] = await Promise.all([
          restaurantRepository.findManyPublic({
            ...baseFilters,
            orderBy,
            skip,
            take: query.limit,
          }),
          restaurantRepository.countPublic(baseFilters),
        ]);

        const result = {
          items: rows.map((r) => ({ ...r, ratingAvg: Number(r.ratingAvg) })),
          meta: { page: query.page, limit: query.limit, total },
        };
        await setCache(cacheKey, result, LIST_CACHE_TTL);
        return result;
      }

      const rows = await restaurantRepository.findManyPublic(baseFilters);
      const enriched = rows
        .map((r) => {
          const distanceKm =
            r.lat !== null && r.lng !== null
              ? Number(haversineKm(query.lat!, query.lng!, Number(r.lat), Number(r.lng)).toFixed(2))
              : null;
          return {
            ...r,
            ratingAvg: Number(r.ratingAvg),
            ...(distanceKm !== null ? { distanceKm } : {}),
          };
        })
        .filter((r) => r.distanceKm !== undefined && r.distanceKm <= query.radius);

      enriched.sort((a, b) => {
        if (query.sort === 'name') return a.name.localeCompare(b.name);
        if (query.sort === 'distance') {
          return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
        }
        return b.ratingAvg - a.ratingAvg;
      });

      const total = enriched.length;
      const start = (query.page - 1) * query.limit;
      const result = {
        items: enriched.slice(start, start + query.limit),
        meta: { page: query.page, limit: query.limit, total },
      };

      await setCache(cacheKey, result, LIST_CACHE_TTL);
      return result;
    });
  },

  async getRestaurantById(id: string, requester: { id: string; role: UserRole }) {
    const restaurant = await restaurantRepository.findById(id);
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

    return restaurant;
  },

  async createRestaurant(
    ownerId: string,
    input: {
      name: string;
      description?: string;
      address: string;
      lat?: number;
      lng?: number;
      openingTime?: string;
      closingTime?: string;
    }
  ) {
    const restaurant = await restaurantRepository.create({
      ownerId,
      name: input.name,
      description: input.description,
      address: input.address,
      lat: input.lat,
      lng: input.lng,
      openingTime: toTimeDate(input.openingTime),
      closingTime: toTimeDate(input.closingTime),
      isApproved: false,
    });

    await invalidateRestaurantCaches();
    return restaurant;
  },

  async updateRestaurant(
    id: string,
    requester: { id: string; role: UserRole },
    input: {
      name?: string;
      description?: string;
      address?: string;
      lat?: number;
      lng?: number;
      openingTime?: string;
      closingTime?: string;
      isOpen?: boolean;
    }
  ) {
    const existing = await restaurantRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Restaurant not found');
    }

    if (requester.role !== UserRole.admin && existing.ownerId !== requester.id) {
      throw new ApiError(403, 'You do not own this restaurant');
    }

    const updated = await restaurantRepository.update(id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.lat !== undefined ? { lat: input.lat } : {}),
      ...(input.lng !== undefined ? { lng: input.lng } : {}),
      ...(input.openingTime !== undefined ? { openingTime: toTimeDate(input.openingTime) } : {}),
      ...(input.closingTime !== undefined ? { closingTime: toTimeDate(input.closingTime) } : {}),
      ...(input.isOpen !== undefined ? { isOpen: input.isOpen } : {}),
    });

    await invalidateRestaurantCaches(id);
    return updated;
  },
};
