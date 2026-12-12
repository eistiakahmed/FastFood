/**
 * Query key factory. Each feature adds its own keys here as it is built so that
 * invalidation stays consistent: queryKeys.restaurants.detail(id), etc.
 */
export const queryKeys = {
  session: ['session'] as const,
} as const;
