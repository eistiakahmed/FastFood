import { env } from '../config/env';
import { logger } from '../config/logger';
import { ApiError } from '../utils/ApiError';
import { getCache, setCache } from '../utils/cache';

const ID_TOKEN_KEY = 'bkash:id_token';
const REFRESH_TOKEN_KEY = 'bkash:refresh_token';
const REFRESH_TOKEN_TTL_SECONDS = 28 * 24 * 60 * 60;
const BKASH_TIMEOUT_MS = 10000;

interface BkashTokenResponse {
  statusCode?: string;
  statusMessage?: string;
  id_token?: string;
  refresh_token?: string;
  expires_in?: number;
}

interface BkashCreateResponse {
  statusCode?: string;
  statusMessage?: string;
  paymentID?: string;
  bkashURL?: string;
}

export interface BkashExecuteResponse {
  statusCode?: string;
  statusMessage?: string;
  paymentID?: string;
  trxID?: string;
  amount?: string;
  transactionStatus?: string;
}

export function isBkashConfigured(): boolean {
  return Boolean(
    env.BKASH_BASE_URL &&
      env.BKASH_APP_KEY &&
      env.BKASH_APP_SECRET &&
      env.BKASH_USERNAME &&
      env.BKASH_PASSWORD &&
      env.BKASH_CALLBACK_URL
  );
}

async function postJson<T>(
  path: string,
  headers: Record<string, string>,
  body: Record<string, unknown>
): Promise<T> {
  const baseUrl = env.BKASH_BASE_URL!.replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(BKASH_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new ApiError(502, `bKash gateway HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

async function cacheTokens(data: BkashTokenResponse): Promise<string> {
  if (data.statusCode !== '0000' || !data.id_token) {
    throw new ApiError(502, data.statusMessage ?? 'Failed to obtain bKash token');
  }
  const ttl = Math.max(60, (data.expires_in ?? 3600) - 120);
  await setCache(ID_TOKEN_KEY, data.id_token, ttl);
  if (data.refresh_token) {
    await setCache(REFRESH_TOKEN_KEY, data.refresh_token, REFRESH_TOKEN_TTL_SECONDS);
  }
  return data.id_token;
}

export const bkashClient = {
  async getIdToken(): Promise<string> {
    const cached = await getCache<string>(ID_TOKEN_KEY);
    if (cached) return cached;

    const refreshToken = await getCache<string>(REFRESH_TOKEN_KEY);
    if (refreshToken) {
      try {
        const refreshed = await postJson<BkashTokenResponse>(
          '/tokenized/checkout/token/refresh',
          {
            username: env.BKASH_USERNAME!,
            password: env.BKASH_PASSWORD!,
          },
          {
            app_key: env.BKASH_APP_KEY!,
            app_secret: env.BKASH_APP_SECRET!,
            refresh_token: refreshToken,
          }
        );
        if (refreshed.statusCode === '0000' && refreshed.id_token) {
          return cacheTokens(refreshed);
        }
      } catch (err) {
        logger.warn('bKash token refresh failed, falling back to grant', {
          message: (err as Error).message,
        });
      }
    }

    const granted = await postJson<BkashTokenResponse>(
      '/tokenized/checkout/token/grant',
      {
        username: env.BKASH_USERNAME!,
        password: env.BKASH_PASSWORD!,
      },
      {
        app_key: env.BKASH_APP_KEY!,
        app_secret: env.BKASH_APP_SECRET!,
      }
    );

    return cacheTokens(granted);
  },

  async createPayment(params: {
    orderId: string;
    amount: number;
    payerReference: string;
  }): Promise<{ paymentID: string; bkashURL: string }> {
    const idToken = await this.getIdToken();
    const res = await postJson<BkashCreateResponse>(
      '/tokenized/checkout/create',
      {
        authorization: idToken,
        'x-app-key': env.BKASH_APP_KEY!,
      },
      {
        mode: '0011',
        payerReference: params.payerReference,
        callbackURL: env.BKASH_CALLBACK_URL!,
        amount: params.amount.toFixed(2),
        currency: 'BDT',
        intent: 'sale',
        merchantInvoiceNumber: params.orderId,
      }
    );

    if (res.statusCode !== '0000' || !res.paymentID || !res.bkashURL) {
      throw new ApiError(502, res.statusMessage ?? 'Failed to create bKash payment');
    }

    return { paymentID: res.paymentID, bkashURL: res.bkashURL };
  },

  async executeOrQueryPayment(paymentID: string): Promise<BkashExecuteResponse> {
    const idToken = await this.getIdToken();
    const authHeaders = {
      authorization: idToken,
      'x-app-key': env.BKASH_APP_KEY!,
    };

    try {
      return await postJson<BkashExecuteResponse>(
        '/tokenized/checkout/execute',
        authHeaders,
        { paymentID }
      );
    } catch (err) {
      logger.warn('bKash execute failed, querying payment status', {
        paymentID,
        message: (err as Error).message,
      });
      return postJson<BkashExecuteResponse>(
        '/tokenized/checkout/payment/status',
        authHeaders,
        { paymentID }
      );
    }
  },
};
