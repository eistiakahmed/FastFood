import { QueryClient } from '@tanstack/react-query';
import { ApiRequestError } from '@/lib/api/errors';

const NO_RETRY_STATUSES = new Set([400, 401, 403, 404, 409, 422]);

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (error instanceof ApiRequestError && NO_RETRY_STATUSES.has(error.status)) return false;
          return failureCount < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}
