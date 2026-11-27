import { describe, expect, it } from 'vitest';
import { LOGIN_FAILURE_LIMIT, LOGIN_WINDOW_SECONDS } from './contracts.ts';
import { evaluateLoginRateLimit } from './rate-limit.ts';

const WINDOW_MS = LOGIN_WINDOW_SECONDS * 1000;

describe('login rate limit evaluation', () => {
  it('permits up to 4 failures within the 15-minute window and locks on the 5th', () => {
    const start = 1_700_000_000_000;
    const fourFailures = [start, start + 1000, start + 2000, start + 3000];
    const unlocked = evaluateLoginRateLimit(fourFailures, start + 4000);
    expect(unlocked).toEqual({
      locked: false,
      retryAfterSeconds: 0,
      remainingAttempts: LOGIN_FAILURE_LIMIT - 4,
    });

    const fiveFailures = [...fourFailures, start + 5000];
    const locked = evaluateLoginRateLimit(fiveFailures, start + 6000);
    expect(locked.locked).toBe(true);
    expect(locked.remainingAttempts).toBe(0);
    expect(locked.retryAfterSeconds).toBe(LOGIN_WINDOW_SECONDS - 1);
  });

  it('lifts the lock after 15 minutes pass from the newest failure', () => {
    const start = 1_700_000_000_000;
    const fiveFailures = [start, start + 1000, start + 2000, start + 3000, start + 4000];
    const afterExpiry = evaluateLoginRateLimit(fiveFailures, start + 4000 + WINDOW_MS);
    expect(afterExpiry).toEqual({
      locked: false,
      retryAfterSeconds: 0,
      remainingAttempts: LOGIN_FAILURE_LIMIT,
    });
  });

  it('does not lock when 5 failures span more than 15 minutes', () => {
    const start = 1_700_000_000_000;
    const spreadFailures = [
      start,
      start + WINDOW_MS + 1000,
      start + WINDOW_MS + 2000,
      start + WINDOW_MS + 3000,
      start + WINDOW_MS + 4000,
    ];
    const result = evaluateLoginRateLimit(spreadFailures, start + WINDOW_MS + 5000);
    expect(result).toEqual({
      locked: false,
      retryAfterSeconds: 0,
      remainingAttempts: 1,
    });
  });
});
