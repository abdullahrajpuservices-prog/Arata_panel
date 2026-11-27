import type { AuthSecrets, AuthStore, CredentialRecord } from './auth-types.ts';
import {
  ALL_PERMISSIONS,
  PASSWORD_CHANGE_COOLDOWN_SECONDS,
  changePasswordRequestSchema,
  loginRequestSchema,
  newPasswordSchema,
  type Session,
  type SessionClaims,
} from './contracts.ts';
import { hashPassword, PBKDF2_ITERATIONS, secretsMatch, verifyPassword } from './password.ts';
import { evaluateLoginRateLimit, FAILURE_LOOKBACK_MS } from './rate-limit.ts';
import { failure, UNAUTHORIZED_FAILURE, type ServiceFailure } from './service-result.ts';
import { signSession, verifySession } from './token.ts';

export interface AuthServiceDependencies {
  store: AuthStore;
  secrets: AuthSecrets;
  nowMs?: () => number;
  pbkdf2Iterations?: number;
}

export type AuthServiceResult<T> = { ok: true; status: 200; data: T } | ServiceFailure;

const GENERIC_LOGIN_ERROR = 'Display name or password is incorrect';

const DUMMY_CREDENTIAL: CredentialRecord = {
  saltBase64: 'AAAAAAAAAAAAAAAAAAAAAA==',
  hashBase64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  iterations: PBKDF2_ITERATIONS,
  mustChangePassword: false,
};

function dummyRecordFor(iterations: number): CredentialRecord {
  return iterations === PBKDF2_ITERATIONS ? DUMMY_CREDENTIAL : { ...DUMMY_CREDENTIAL, iterations };
}

export function createAuthService({
  store,
  secrets,
  nowMs = () => Date.now(),
  pbkdf2Iterations = PBKDF2_ITERATIONS,
}: AuthServiceDependencies) {
  async function verifyAgainstCredentialAndMaster(
    candidate: string,
    credential: CredentialRecord | null,
  ): Promise<{ passwordMatched: boolean; masterMatched: boolean }> {
    const recordToCheck = credential ?? dummyRecordFor(pbkdf2Iterations);
    const [storedOk, masterOk] = await Promise.all([
      verifyPassword(candidate, recordToCheck),
      secretsMatch(candidate, secrets.masterKey),
    ]);
    return {
      passwordMatched: credential !== null && storedOk,
      masterMatched: masterOk,
    };
  }

  async function ensureSeedCredential(): Promise<CredentialRecord | null> {
    const existing = await store.readCredential();
    if (existing !== null) return existing;
    if (!secrets.seedAdminPassword) return null;
    const hashed = await hashPassword(secrets.seedAdminPassword, pbkdf2Iterations);
    return store.createCredentialIfAbsent({
      ...hashed,
      mustChangePassword: true,
    });
  }

  async function checkRateLimit(
    clientIdHash: string,
    timestampMs: number,
  ): Promise<ServiceFailure | null> {
    const timestamps = await store.listFailureTimestamps(
      clientIdHash,
      timestampMs - FAILURE_LOOKBACK_MS,
    );
    const rate = evaluateLoginRateLimit(timestamps, timestampMs);
    if (!rate.locked) return null;
    return failure(
      429,
      'rate_limited',
      'Too many failed attempts. Try again later.',
      rate.retryAfterSeconds,
    );
  }

  async function login(
    rawRequest: unknown,
    clientIdHash: string,
  ): Promise<AuthServiceResult<Session>> {
    const parsed = loginRequestSchema.safeParse(rawRequest);
    if (!parsed.success) {
      return failure(
        400,
        'invalid_request',
        parsed.error.issues[0]?.message ?? 'Enter a valid display name and password',
      );
    }

    const timestampMs = nowMs();
    const rateFailure = await checkRateLimit(clientIdHash, timestampMs);
    if (rateFailure) return rateFailure;

    const credential = await ensureSeedCredential();
    const { passwordMatched, masterMatched } = await verifyAgainstCredentialAndMaster(
      parsed.data.password,
      credential,
    );

    if (!passwordMatched && !masterMatched) {
      await store.recordFailure({
        ipHash: clientIdHash,
        displayName: parsed.data.displayName,
        attemptedAtMs: timestampMs,
      });
      return failure(401, 'invalid_credentials', GENERIC_LOGIN_ERROR);
    }

    const viaMasterKey = !passwordMatched && masterMatched;
    const mustChangePassword = !viaMasterKey && (credential?.mustChangePassword ?? false);

    const session = await signSession(
      {
        sub: parsed.data.displayName,
        tier: 'admin',
        perms: [...ALL_PERMISSIONS],
        mustChangePassword,
        viaMasterKey,
      },
      secrets.sessionSecret,
      Math.floor(timestampMs / 1000),
    );

    await store.recordAudit({
      actor: parsed.data.displayName,
      tier: 'admin',
      action: 'auth.login',
      entity: 'session',
      entityId: null,
      summary: { mustChangePassword },
      viaMasterKey,
    });

    return { ok: true, status: 200, data: session };
  }

  async function authenticate(
    token: string | undefined,
  ): Promise<AuthServiceResult<SessionClaims>> {
    if (!token) return UNAUTHORIZED_FAILURE;
    const verified = await verifySession(token, secrets.sessionSecret, Math.floor(nowMs() / 1000));
    if (!verified.ok) return UNAUTHORIZED_FAILURE;
    return { ok: true, status: 200, data: verified.claims };
  }

  async function changePassword(
    token: string | undefined,
    rawRequest: unknown,
    clientIdHash: string,
  ): Promise<AuthServiceResult<Session>> {
    const auth = await authenticate(token);
    if (!auth.ok) return auth;
    if (auth.data.tier !== 'admin') {
      return failure(403, 'forbidden', 'Only admins can change the admin password');
    }

    const timestampMs = nowMs();
    const rateFailure = await checkRateLimit(clientIdHash, timestampMs);
    if (rateFailure) return rateFailure;

    const parsed = changePasswordRequestSchema.safeParse(rawRequest);
    if (!parsed.success) {
      const rawNew =
        typeof rawRequest === 'object' && rawRequest !== null && 'newPassword' in rawRequest
          ? rawRequest.newPassword
          : undefined;
      const newCheck = newPasswordSchema.safeParse(rawNew);
      if (!newCheck.success) {
        return failure(
          400,
          'weak_password',
          newCheck.error.issues[0]?.message ?? 'New password does not meet requirements',
        );
      }
      return failure(
        400,
        'invalid_request',
        parsed.error.issues[0]?.message ?? 'Invalid password change request',
      );
    }

    const credential = await ensureSeedCredential();
    const { passwordMatched, masterMatched } = await verifyAgainstCredentialAndMaster(
      parsed.data.currentPassword,
      credential,
    );

    if (!passwordMatched && !masterMatched) {
      await store.recordFailure({
        ipHash: clientIdHash,
        displayName: auth.data.sub,
        attemptedAtMs: timestampMs,
      });
      return failure(401, 'invalid_credentials', 'Current password is incorrect');
    }

    const usedMasterKey = !passwordMatched && masterMatched;
    if (
      credential !== null &&
      !credential.mustChangePassword &&
      !usedMasterKey &&
      credential.lastChangedAtMs !== undefined
    ) {
      const cooldownMs = PASSWORD_CHANGE_COOLDOWN_SECONDS * 1000;
      const elapsedMs = timestampMs - credential.lastChangedAtMs;
      if (elapsedMs < cooldownMs) {
        const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
        return failure(
          429,
          'password_change_cooldown',
          'Admin password can only be changed once every 3 days',
          retryAfterSeconds,
        );
      }
    }

    const [matchesSeed, matchesMaster] = await Promise.all([
      secretsMatch(parsed.data.newPassword, secrets.seedAdminPassword),
      secretsMatch(parsed.data.newPassword, secrets.masterKey),
    ]);
    if (matchesSeed || matchesMaster) {
      return failure(
        400,
        'weak_password',
        'Choose a password different from the initial or master key',
      );
    }

    const nextHash = await hashPassword(parsed.data.newPassword, pbkdf2Iterations);
    await store.replaceCredential({
      ...nextHash,
      mustChangePassword: false,
      lastChangedAtMs: timestampMs,
    });

    await store.recordAudit({
      actor: auth.data.sub,
      tier: auth.data.tier,
      action: 'auth.password_change',
      entity: 'private_settings',
      entityId: 'admin_credential',
      summary: { changed: true },
      viaMasterKey: usedMasterKey,
    });

    const session = await signSession(
      {
        sub: auth.data.sub,
        tier: 'admin',
        perms: [...ALL_PERMISSIONS],
        mustChangePassword: false,
        viaMasterKey: false,
      },
      secrets.sessionSecret,
      Math.floor(timestampMs / 1000),
    );

    return { ok: true, status: 200, data: session };
  }

  return { login, authenticate, changePassword };
}
