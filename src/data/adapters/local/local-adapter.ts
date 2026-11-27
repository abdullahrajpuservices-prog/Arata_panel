import { createAdminApi } from '@shared/admin-api-core.ts';
import { createAuthService } from '@shared/auth-service.ts';
import type { AuthSecrets } from '@shared/auth-types.ts';
import {
  auditListResponseSchema,
  panelDataSnapshotSchema,
  type AdminAction,
  type AuditListQuery,
  type ChangePasswordRequest,
  type LoginRequest,
  type VisitorVisibility,
} from '@shared/contracts.ts';
import type { AuthPort, DataLayer, DataPort, PortResult } from '../../ports/index.ts';
import { createLocalStores } from './local-store.ts';

const LOCAL_SESSION_SECRET_KEY = 'arata.local.session_secret';
const LOCAL_CLIENT_ID = 'local-dev-client';

let memorySessionSecret: string | undefined;

function readOrCreateSessionSecret(): string {
  if (memorySessionSecret) return memorySessionSecret;
  try {
    const existing = window.sessionStorage.getItem(LOCAL_SESSION_SECRET_KEY);
    if (existing && existing.length >= 32) {
      memorySessionSecret = existing;
      return existing;
    }
  } catch {
    memorySessionSecret = undefined;
  }

  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const generated = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  memorySessionSecret = generated;
  try {
    window.sessionStorage.setItem(LOCAL_SESSION_SECRET_KEY, generated);
  } catch {
    return generated;
  }
  return generated;
}

function readLocalSecrets(): AuthSecrets {
  const seed = import.meta.env.VITE_LOCAL_DEV_PASSWORD?.trim();
  const master = import.meta.env.VITE_LOCAL_DEV_MASTER_KEY?.trim();
  return {
    seedAdminPassword: seed && seed.length > 0 ? seed : undefined,
    masterKey: master && master.length > 0 ? master : undefined,
    sessionSecret: readOrCreateSessionSecret(),
  };
}

function missingSeedFailure<T>(): PortResult<T> {
  return {
    ok: false,
    error: {
      code: 'not_configured',
      message:
        'Local dev credentials are missing. Set VITE_LOCAL_DEV_PASSWORD in .env.local or run via npm run test:e2e.',
    },
  };
}

export function createLocalAdapter(): DataLayer {
  const { authStore, adminStore, readPublicSettings, readStatsLabData, readPanelData } =
    createLocalStores();

  function buildAuthService() {
    const secrets = readLocalSecrets();
    if (!secrets.seedAdminPassword && !secrets.masterKey) return null;
    return createAuthService({ store: authStore, secrets });
  }

  function buildAdminApi() {
    return createAdminApi({ secrets: readLocalSecrets(), store: adminStore });
  }

  async function dispatchAdminAction(
    token: string,
    action: AdminAction,
  ): Promise<PortResult<undefined>> {
    try {
      const result = await buildAdminApi().handle(token, action);
      if (!result.ok) {
        return { ok: false, error: result.error.error };
      }
      return { ok: true, value: undefined };
    } catch (error) {
      return {
        ok: false,
        error: {
          code: 'invalid_request',
          message: error instanceof Error ? error.message : 'Action failed',
        },
      };
    }
  }

  const auth: AuthPort = {
    async login(request: LoginRequest) {
      const service = buildAuthService();
      if (!service) return missingSeedFailure();
      const result = await service.login(request, LOCAL_CLIENT_ID);
      if (!result.ok) {
        return { ok: false, error: result.error.error };
      }
      return { ok: true, value: result.data };
    },

    async changePassword(token: string, request: ChangePasswordRequest) {
      const service = buildAuthService();
      if (!service) return missingSeedFailure();
      const result = await service.changePassword(token, request, LOCAL_CLIENT_ID);
      if (!result.ok) {
        return { ok: false, error: result.error.error };
      }
      return { ok: true, value: result.data };
    },
  };

  const data: DataPort = {
    async readPublicSettings() {
      const value = await readPublicSettings();
      return { ok: true, value };
    },

    async readStatsLabData() {
      const value = await readStatsLabData();
      return { ok: true, value };
    },

    async readPanelData(token?: string) {
      if (token) {
        const result = await buildAdminApi().handle(token, { action: 'admin.readPanelData' });
        if (!result.ok) return { ok: false, error: result.error.error };
        const parsed = panelDataSnapshotSchema.safeParse(result.data.data);
        if (!parsed.success) {
          return {
            ok: false,
            error: { code: 'server_error', message: 'Invalid panel snapshot data' },
          };
        }
        return { ok: true, value: parsed.data };
      }
      const value = await readPanelData(false);
      return { ok: true, value };
    },

    async readAuditLog(token: string, query?: AuditListQuery) {
      const result = await buildAdminApi().handle(token, {
        action: 'audit.list',
        payload: query ?? {},
      });
      if (!result.ok) return { ok: false, error: result.error.error };
      const parsed = auditListResponseSchema.safeParse(result.data.data);
      if (!parsed.success) {
        return {
          ok: false,
          error: { code: 'server_error', message: 'Invalid audit log payload' },
        };
      }
      return { ok: true, value: parsed.data };
    },

    updateVisitorVisibility: (token: string, visibility: VisitorVisibility) =>
      dispatchAdminAction(token, {
        action: 'settings.updateVisitorVisibility',
        payload: visibility,
      }),

    dispatchAdminAction,
  };

  return { mode: 'local', auth, data };
}
