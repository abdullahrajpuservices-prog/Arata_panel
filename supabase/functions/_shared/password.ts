import type { CredentialRecord } from './auth-types.ts';

export const PBKDF2_ITERATIONS = 210_000;

const SALT_BYTES = 16;
const DERIVED_KEY_BYTES = 32;

const textEncoder = new TextEncoder();

export type PasswordHash = Pick<CredentialRecord, 'saltBase64' | 'hashBase64' | 'iterations'>;

export function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export function decodeBase64(encoded: string): Uint8Array<ArrayBuffer> {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let difference = a.length ^ b.length;
  const longest = Math.max(a.length, b.length);
  for (let index = 0; index < longest; index += 1) {
    difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return difference === 0;
}

async function digestSha256(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', textEncoder.encode(value)));
}

export async function secretsMatch(
  candidate: string,
  expected: string | undefined,
): Promise<boolean> {
  const [candidateDigest, expectedDigest] = await Promise.all([
    digestSha256(candidate),
    digestSha256(expected ?? ''),
  ]);
  const digestsEqual = constantTimeEqual(candidateDigest, expectedDigest);
  return expected !== undefined && digestsEqual;
}

async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    baseKey,
    DERIVED_KEY_BYTES * 8,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(
  password: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<PasswordHash> {
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new RangeError('PBKDF2 iterations must be a positive integer');
  }
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const derived = await deriveKey(password, salt, iterations);
  return {
    saltBase64: encodeBase64(salt),
    hashBase64: encodeBase64(derived),
    iterations,
  };
}

export async function verifyPassword(password: string, record: PasswordHash): Promise<boolean> {
  const derived = await deriveKey(password, decodeBase64(record.saltBase64), record.iterations);
  return constantTimeEqual(derived, decodeBase64(record.hashBase64));
}
