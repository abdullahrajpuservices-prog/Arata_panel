import { describe, expect, it } from 'vitest';
import {
  PBKDF2_ITERATIONS,
  constantTimeEqual,
  hashPassword,
  secretsMatch,
  verifyPassword,
} from './password.ts';

describe('password hashing and constant-time comparisons', () => {
  it('hashes and verifies with per-record unique salts and required iterations floor', async () => {
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(210_000);

    const first = await hashPassword('arata-clan-test-pass-1', 1000);
    const second = await hashPassword('arata-clan-test-pass-1', 1000);

    expect(first.iterations).toBe(1000);
    expect(first.saltBase64).not.toBe(second.saltBase64);
    expect(first.hashBase64).not.toBe(second.hashBase64);
    expect(await verifyPassword('arata-clan-test-pass-1', first)).toBe(true);
    expect(await verifyPassword('arata-clan-test-pass-2', first)).toBe(false);
  });

  it('rejects invalid iteration counts', async () => {
    await expect(hashPassword('password-1234', 0)).rejects.toThrow(RangeError);
    await expect(hashPassword('password-1234', 1.5)).rejects.toThrow(RangeError);
  });

  it('compares byte arrays and secret strings in constant time', async () => {
    const left = new Uint8Array([1, 2, 3, 4]);
    const right = new Uint8Array([1, 2, 3, 4]);
    const diff = new Uint8Array([1, 2, 3, 5]);
    const shorter = new Uint8Array([1, 2, 3]);

    expect(constantTimeEqual(left, right)).toBe(true);
    expect(constantTimeEqual(left, diff)).toBe(false);
    expect(constantTimeEqual(left, shorter)).toBe(false);

    expect(await secretsMatch('alpha-secret', 'alpha-secret')).toBe(true);
    expect(await secretsMatch('alpha-secret', 'beta-secret')).toBe(false);
    expect(await secretsMatch('', undefined)).toBe(false);
  });
});
