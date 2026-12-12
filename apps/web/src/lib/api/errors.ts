import type { ApiFailure, FieldError } from './types';

/** Typed error thrown by every API helper. UI reads `message` and `fieldErrors`. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly fieldErrors: FieldError[];

  constructor(status: number, message: string, fieldErrors: FieldError[] = []) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  /** Map of field name → first message, for form libraries. */
  get fieldMessages(): Record<string, string> {
    return Object.fromEntries(this.fieldErrors.map((e) => [e.field, e.message]));
  }
}

export const NETWORK_ERROR_MESSAGE = 'Cannot reach the server. Check your connection and try again.';

function isFailure(body: unknown): body is ApiFailure {
  return typeof body === 'object' && body !== null && 'message' in body;
}

export function toApiError(status: number, body: unknown): ApiRequestError {
  if (isFailure(body)) {
    return new ApiRequestError(status, body.message, body.errors ?? []);
  }
  return new ApiRequestError(status, 'Something went wrong. Please try again.');
}
