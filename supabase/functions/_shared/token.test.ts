import { describe, expect, it } from 'vitest';
import { ALL_PERMISSIONS, SESSION_TTL_SECONDS } from './contracts.ts';
import { signSession, verifySession } from './token.ts';

const VALID_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';
const OTHER_SECRET = 'fedcba9876543210fedcba9876543210fedcba9876543210';

const BASE_CLAIMS = {
  sub: 'Blaze',
  tier: 'admin' as const,
  perms: [...ALL_PERMISSIONS],
  mustChangePassword: false,
  viaMasterKey: false,
};

function encodeBase64Url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

describe('HS256 session tokens', () => {
  it('signs and verifies claims with an 8-hour TTL', async () => {
    const now = 1_700_000_000;
    const session = await signSession(BASE_CLAIMS, VALID_SECRET, now);

    expect(session.claims.exp).toBe(now + SESSION_TTL_SECONDS);

    const verified = await verifySession(session.token, VALID_SECRET, now + 60);
    expect(verified).toEqual({
      ok: true,
      claims: { ...BASE_CLAIMS, exp: now + SESSION_TTL_SECONDS },
    });
  });

  it('rejects tampered payloads, tampered signatures, wrong secrets, expired tokens, and alg none', async () => {
    const now = 1_700_000_000;
    const session = await signSession(BASE_CLAIMS, VALID_SECRET, now);
    const parts = session.token.split('.');
    expect(parts).toHaveLength(3);

    const tamperedPayload = `${parts[0]}.${encodeBase64Url({
      ...session.claims,
      sub: 'Hijacked',
    })}.${parts[2]}`;
    expect(await verifySession(tamperedPayload, VALID_SECRET, now)).toEqual({
      ok: false,
      reason: 'invalid',
    });

    const flippedSig = `${parts[0]}.${parts[1]}.${parts[2]?.slice(0, -1)}X`;
    expect(await verifySession(flippedSig, VALID_SECRET, now)).toEqual({
      ok: false,
      reason: 'invalid',
    });

    expect(await verifySession(session.token, OTHER_SECRET, now)).toEqual({
      ok: false,
      reason: 'invalid',
    });

    expect(await verifySession(session.token, VALID_SECRET, now + SESSION_TTL_SECONDS + 1)).toEqual(
      {
        ok: false,
        reason: 'expired',
      },
    );

    const algNoneToken = `${encodeBase64Url({ alg: 'none', typ: 'JWT' })}.${encodeBase64Url({
      ...session.claims,
    })}.`;
    expect(await verifySession(algNoneToken, VALID_SECRET, now)).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('rejects session secrets shorter than 32 bytes', async () => {
    await expect(signSession(BASE_CLAIMS, 'too-short-secret', 1_700_000_000)).rejects.toThrow(
      RangeError,
    );
    expect(await verifySession('anything', 'too-short-secret', 1_700_000_000)).toEqual({
      ok: false,
      reason: 'invalid_secret',
    });
  });
});
