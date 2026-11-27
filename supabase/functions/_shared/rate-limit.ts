import { LOGIN_FAILURE_LIMIT, LOGIN_WINDOW_SECONDS } from './contracts.ts';

const WINDOW_MS = LOGIN_WINDOW_SECONDS * 1000;

export const FAILURE_LOOKBACK_MS = WINDOW_MS * 2;

export interface LoginRateLimit {
  locked: boolean;
  retryAfterSeconds: number;
  remainingAttempts: number;
}

export function evaluateLoginRateLimit(
  failureTimestampsMs: readonly number[],
  nowMs: number,
): LoginRateLimit {
  const newestFirst = [...failureTimestampsMs].sort((a, b) => b - a);
  const newest = newestFirst[0];
  const limitingFailure = newestFirst[LOGIN_FAILURE_LIMIT - 1];

  if (newest !== undefined && limitingFailure !== undefined) {
    const lockedUntilMs = newest + WINDOW_MS;
    const burstFitsWindow = newest - limitingFailure < WINDOW_MS;
    if (burstFitsWindow && nowMs < lockedUntilMs) {
      return {
        locked: true,
        retryAfterSeconds: Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000)),
        remainingAttempts: 0,
      };
    }
  }

  const failuresInWindow = newestFirst.filter(
    (timestamp) => timestamp > nowMs - WINDOW_MS && timestamp <= nowMs,
  ).length;
  return {
    locked: false,
    retryAfterSeconds: 0,
    remainingAttempts: Math.max(0, LOGIN_FAILURE_LIMIT - failuresInWindow),
  };
}
