import { describe, expect, it } from 'vitest';
import { createAuthService } from './auth-service.ts';
import type {
  AuditEntry,
  AuthSecrets,
  AuthStore,
  CredentialRecord,
  FailureRecord,
} from './auth-types.ts';
import { LOGIN_WINDOW_SECONDS, PASSWORD_CHANGE_COOLDOWN_SECONDS } from './contracts.ts';

function createMemoryAuthStore() {
  let credential: CredentialRecord | null = null;
  const failures: FailureRecord[] = [];
  const audits: AuditEntry[] = [];

  const store: AuthStore = {
    async readCredential() {
      return credential;
    },
    async createCredentialIfAbsent(record) {
      credential ??= record;
      return credential;
    },
    async replaceCredential(record) {
      credential = record;
    },
    async listFailureTimestamps(ipHash, sinceMs) {
      return failures
        .filter((item) => item.ipHash === ipHash && item.attemptedAtMs >= sinceMs)
        .map((item) => item.attemptedAtMs);
    },
    async recordFailure(record) {
      failures.push(record);
    },
    async recordAudit(entry) {
      audits.push(entry);
    },
  };

  return { store, failures, audits };
}

const TEST_SECRETS: AuthSecrets = {
  seedAdminPassword: 'seed-initial-password',
  masterKey: 'master-recovery-secret-key',
  sessionSecret: 'test-session-secret-with-at-least-32-bytes',
};

describe('auth service lifecycle', () => {
  it('enforces seed login mustChangePassword, password rotation, master key login, and rate limits', async () => {
    let clockMs = 1_700_000_000_000;
    const { store, failures, audits } = createMemoryAuthStore();
    const service = createAuthService({
      store,
      secrets: TEST_SECRETS,
      nowMs: () => clockMs,
      pbkdf2Iterations: 1000,
    });

    const wrongPass = await service.login(
      { displayName: 'Blaze', password: 'wrong-password' },
      'ip-hash-1',
    );
    expect(wrongPass.ok).toBe(false);
    if (!wrongPass.ok) {
      expect(wrongPass.status).toBe(401);
      expect(wrongPass.error.error.code).toBe('invalid_credentials');
      expect(wrongPass.error.error.message).toBe('Display name or password is incorrect');
    }

    const noSeedService = createAuthService({
      store: createMemoryAuthStore().store,
      secrets: {
        seedAdminPassword: undefined,
        masterKey: undefined,
        sessionSecret: TEST_SECRETS.sessionSecret,
      },
      nowMs: () => clockMs,
      pbkdf2Iterations: 1000,
    });
    const noSeedFail = await noSeedService.login(
      { displayName: 'Nobody', password: 'wrong-password' },
      'ip-hash-2',
    );
    expect(noSeedFail).toEqual(wrongPass);

    const seedLogin = await service.login(
      { displayName: 'Blaze', password: TEST_SECRETS.seedAdminPassword ?? '' },
      'ip-hash-1',
    );
    expect(seedLogin.ok).toBe(true);
    if (!seedLogin.ok) throw new Error('Expected seed login success');
    expect(seedLogin.data.claims.mustChangePassword).toBe(true);
    expect(seedLogin.data.claims.viaMasterKey).toBe(false);

    const shortPw = await service.changePassword(
      seedLogin.data.token,
      { currentPassword: TEST_SECRETS.seedAdminPassword ?? '', newPassword: 'short' },
      'ip-hash-1',
    );
    expect(shortPw.ok).toBe(false);
    if (!shortPw.ok) expect(shortPw.error.error.code).toBe('weak_password');

    const masterAsNewPw = await service.changePassword(
      seedLogin.data.token,
      {
        currentPassword: TEST_SECRETS.seedAdminPassword ?? '',
        newPassword: TEST_SECRETS.masterKey ?? '',
      },
      'ip-hash-1',
    );
    expect(masterAsNewPw.ok).toBe(false);
    if (!masterAsNewPw.ok) expect(masterAsNewPw.error.error.code).toBe('weak_password');

    const badCurrentPw = await service.changePassword(
      seedLogin.data.token,
      { currentPassword: 'not-the-current-password', newPassword: 'custom-strong-password-99' },
      'ip-hash-1',
    );
    expect(badCurrentPw.ok).toBe(false);
    if (!badCurrentPw.ok) expect(badCurrentPw.error.error.code).toBe('invalid_credentials');

    const rotated = await service.changePassword(
      seedLogin.data.token,
      {
        currentPassword: TEST_SECRETS.seedAdminPassword ?? '',
        newPassword: 'custom-strong-password-99',
      },
      'ip-hash-1',
    );
    expect(rotated.ok).toBe(true);
    if (!rotated.ok) throw new Error('Expected password change success');
    expect(rotated.data.claims.mustChangePassword).toBe(false);
    expect(rotated.data.claims.viaMasterKey).toBe(false);

    const oldSeedRetry = await service.login(
      { displayName: 'Blaze', password: TEST_SECRETS.seedAdminPassword ?? '' },
      'ip-hash-1',
    );
    expect(oldSeedRetry.ok).toBe(false);

    const masterLogin = await service.login(
      { displayName: 'Blaze', password: TEST_SECRETS.masterKey ?? '' },
      'ip-hash-1',
    );
    expect(masterLogin.ok).toBe(true);
    if (!masterLogin.ok) throw new Error('Expected master key login success');
    expect(masterLogin.data.claims.viaMasterKey).toBe(true);
    expect(masterLogin.data.claims.mustChangePassword).toBe(false);
    expect(audits.at(-1)).toMatchObject({
      actor: 'Blaze',
      action: 'auth.login',
      viaMasterKey: true,
    });

    const serializedAudits = JSON.stringify(audits);
    expect(serializedAudits).not.toContain(TEST_SECRETS.seedAdminPassword);
    expect(serializedAudits).not.toContain(TEST_SECRETS.masterKey);
    expect(serializedAudits).not.toContain('custom-strong-password-99');

    for (let attempt = 0; attempt < 5; attempt += 1) {
      clockMs += 1000;
      await service.login({ displayName: 'Attacker', password: 'bad-guess' }, 'ip-hash-locked');
    }
    const lockCountAfterFive = failures.filter((f) => f.ipHash === 'ip-hash-locked').length;
    expect(lockCountAfterFive).toBe(5);

    const lockedOut = await service.login(
      { displayName: 'Blaze', password: 'custom-strong-password-99' },
      'ip-hash-locked',
    );
    expect(lockedOut.ok).toBe(false);
    if (!lockedOut.ok) {
      expect(lockedOut.status).toBe(429);
      expect(lockedOut.error.error.code).toBe('rate_limited');
      expect(lockedOut.error.error.retryAfterSeconds).toBe(LOGIN_WINDOW_SECONDS);
    }
    expect(failures.filter((f) => f.ipHash === 'ip-hash-locked')).toHaveLength(5);

    clockMs += LOGIN_WINDOW_SECONDS * 1000 + 1;
    const unlockedAfterWait = await service.login(
      { displayName: 'Blaze', password: 'custom-strong-password-99' },
      'ip-hash-locked',
    );
    expect(unlockedAfterWait.ok).toBe(true);
  });

  it('enforces a 3-day cooldown between custom password changes unless using master key', async () => {
    let clockMs = 1_700_000_000_000;
    const { store } = createMemoryAuthStore();
    const service = createAuthService({
      store,
      secrets: TEST_SECRETS,
      nowMs: () => clockMs,
      pbkdf2Iterations: 1000,
    });

    const seedLogin = await service.login(
      { displayName: 'Blaze', password: TEST_SECRETS.seedAdminPassword ?? '' },
      'ip-cool-1',
    );
    expect(seedLogin.ok).toBe(true);
    if (!seedLogin.ok) throw new Error('Expected seed login');

    const firstChange = await service.changePassword(
      seedLogin.data.token,
      {
        currentPassword: TEST_SECRETS.seedAdminPassword ?? '',
        newPassword: 'first-custom-password-11',
      },
      'ip-cool-1',
    );
    expect(firstChange.ok).toBe(true);
    if (!firstChange.ok) throw new Error('Expected first custom change');

    clockMs += 60 * 60 * 1000;
    const blockedChange = await service.changePassword(
      firstChange.data.token,
      {
        currentPassword: 'first-custom-password-11',
        newPassword: 'second-custom-password-22',
      },
      'ip-cool-1',
    );
    expect(blockedChange.ok).toBe(false);
    if (!blockedChange.ok) {
      expect(blockedChange.status).toBe(429);
      expect(blockedChange.error.error.code).toBe('password_change_cooldown');
      expect(blockedChange.error.error.retryAfterSeconds).toBe(
        PASSWORD_CHANGE_COOLDOWN_SECONDS - 3600,
      );
    }

    const masterOverride = await service.changePassword(
      firstChange.data.token,
      {
        currentPassword: TEST_SECRETS.masterKey ?? '',
        newPassword: 'master-reset-password-33',
      },
      'ip-cool-1',
    );
    expect(masterOverride.ok).toBe(true);
    if (!masterOverride.ok) throw new Error('Expected master override change');

    clockMs += PASSWORD_CHANGE_COOLDOWN_SECONDS * 1000;
    const freshLogin = await service.login(
      { displayName: 'Blaze', password: 'master-reset-password-33' },
      'ip-cool-1',
    );
    expect(freshLogin.ok).toBe(true);
    if (!freshLogin.ok) throw new Error('Expected login after cooldown');

    const afterCooldown = await service.changePassword(
      freshLogin.data.token,
      {
        currentPassword: 'master-reset-password-33',
        newPassword: 'final-custom-password-44',
      },
      'ip-cool-1',
    );
    expect(afterCooldown.ok).toBe(true);
  });
});
