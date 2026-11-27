import { errors, jwtVerify, SignJWT } from 'jose';
import {
  SESSION_TTL_SECONDS,
  sessionClaimsSchema,
  type Session,
  type SessionClaims,
} from './contracts.ts';

export const MIN_SESSION_SECRET_BYTES = 32;

const SESSION_ALGORITHM = 'HS256';

export type SessionVerification =
  | { ok: true; claims: SessionClaims }
  | { ok: false; reason: 'invalid_secret' | 'expired' | 'invalid' };

export type SessionClaimsInput = Omit<SessionClaims, 'exp'>;

const textEncoder = new TextEncoder();

function currentSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function toSigningKey(secret: string): Uint8Array<ArrayBuffer> | null {
  const key = textEncoder.encode(secret);
  return key.byteLength >= MIN_SESSION_SECRET_BYTES ? key : null;
}

async function importHmacKey(
  raw: Uint8Array<ArrayBuffer>,
  usage: 'sign' | 'verify',
): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

export async function signSession(
  claims: SessionClaimsInput,
  secret: string,
  nowSeconds: number = currentSeconds(),
): Promise<Session> {
  const keyBytes = toSigningKey(secret);
  if (keyBytes === null) {
    throw new RangeError(`Session secret must be at least ${MIN_SESSION_SECRET_BYTES} bytes`);
  }
  const key = await importHmacKey(keyBytes, 'sign');
  const exp = nowSeconds + SESSION_TTL_SECONDS;
  const token = await new SignJWT({
    tier: claims.tier,
    perms: [...claims.perms],
    mustChangePassword: claims.mustChangePassword,
    viaMasterKey: claims.viaMasterKey,
  })
    .setProtectedHeader({ alg: SESSION_ALGORITHM })
    .setSubject(claims.sub)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(exp)
    .sign(key);
  return { token, claims: { ...claims, perms: [...claims.perms], exp } };
}

export async function verifySession(
  token: string,
  secret: string,
  nowSeconds: number = currentSeconds(),
): Promise<SessionVerification> {
  const keyBytes = toSigningKey(secret);
  if (keyBytes === null) {
    return { ok: false, reason: 'invalid_secret' };
  }
  try {
    const key = await importHmacKey(keyBytes, 'verify');
    const { payload } = await jwtVerify(token, key, {
      algorithms: [SESSION_ALGORITHM],
      currentDate: new Date(nowSeconds * 1000),
    });
    const parsed = sessionClaimsSchema.safeParse(payload);
    return parsed.success ? { ok: true, claims: parsed.data } : { ok: false, reason: 'invalid' };
  } catch (error) {
    return { ok: false, reason: error instanceof errors.JWTExpired ? 'expired' : 'invalid' };
  }
}
