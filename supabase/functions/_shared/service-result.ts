import type { ApiError, ApiErrorCode } from './contracts.ts';

export type ServiceFailureStatus = 400 | 401 | 403 | 429 | 500;

export interface ServiceFailure {
  ok: false;
  status: ServiceFailureStatus;
  error: ApiError;
}

export function failure(
  status: ServiceFailureStatus,
  code: ApiErrorCode,
  message: string,
  retryAfterSeconds?: number,
): ServiceFailure {
  const error: ApiError['error'] =
    retryAfterSeconds === undefined ? { code, message } : { code, message, retryAfterSeconds };
  return { ok: false, status, error: { error } };
}

export const UNAUTHORIZED_FAILURE: ServiceFailure = failure(
  401,
  'unauthorized',
  'Sign in again to continue',
);
