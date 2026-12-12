import 'server-only';
import { publicEnv } from './env';

/** Backend base URL for server-side code (SSR fetches, BFF route handlers). */
export const serverEnv = {
  apiUrl: process.env.API_INTERNAL_URL ?? publicEnv.NEXT_PUBLIC_API_URL,
} as const;
