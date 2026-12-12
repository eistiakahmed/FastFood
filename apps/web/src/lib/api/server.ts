import 'server-only';
import { serverEnv } from '@/config/env.server';
import { ApiRequestError, NETWORK_ERROR_MESSAGE, toApiError } from './errors';

export interface ServerFetchOptions {
  /** Seconds to cache the response (ISR-style). Omit for always-fresh. */
  revalidate?: number;
  tags?: string[];
  query?: Record<string, string | number | boolean | undefined | null>;
}

/** Server-component fetch for PUBLIC endpoints (no user token is ever attached). */
export async function serverFetch<T>(path: string, options: ServerFetchOptions = {}): Promise<T> {
  const url = new URL(`${serverEnv.apiUrl}${path}`);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json' },
      ...(options.revalidate === undefined
        ? { cache: 'no-store' as const }
        : { next: { revalidate: options.revalidate, tags: options.tags } }),
    });
  } catch {
    throw new ApiRequestError(0, NETWORK_ERROR_MESSAGE);
  }

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, body);
  return (body as { data: T }).data;
}
