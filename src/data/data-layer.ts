import type { DataLayer, PortResult } from './ports/index.ts';

const NOT_CONFIGURED_MESSAGE =
  'The backend is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY as described in docs/SETUP.md.';

function notConfigured<T>(): Promise<PortResult<T>> {
  return Promise.resolve({
    ok: false,
    error: { code: 'not_configured', message: NOT_CONFIGURED_MESSAGE },
  });
}

export function createUnconfiguredLayer(): DataLayer {
  return {
    mode: 'supabase',
    auth: { login: () => notConfigured(), changePassword: () => notConfigured() },
    data: {
      readPublicSettings: () => notConfigured(),
      readStatsLabData: () => notConfigured(),
      readPanelData: () => notConfigured(),
      readAuditLog: () => notConfigured(),
      updateVisitorVisibility: () => notConfigured(),
      dispatchAdminAction: () => notConfigured(),
    },
  };
}

async function importLayer(): Promise<DataLayer> {
  if (import.meta.env.VITE_DATA_MODE === 'local') {
    const { createLocalAdapter } = await import('./adapters/local/local-adapter.ts');
    return createLocalAdapter();
  }

  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return createUnconfiguredLayer();

  const { createSupabaseAdapter } = await import('./adapters/supabase/supabase-adapter.ts');
  return createSupabaseAdapter({ url, anonKey });
}

export function createLazyDataLayer(): DataLayer {
  let pending: Promise<DataLayer> | undefined;
  const load = () => (pending ??= importLayer());

  return {
    mode: import.meta.env.VITE_DATA_MODE === 'local' ? 'local' : 'supabase',
    auth: {
      login: async (request) => (await load()).auth.login(request),
      changePassword: async (token, request) => (await load()).auth.changePassword(token, request),
    },
    data: {
      readPublicSettings: async () => (await load()).data.readPublicSettings(),
      readStatsLabData: async () => (await load()).data.readStatsLabData(),
      readPanelData: async (token) => (await load()).data.readPanelData(token),
      readAuditLog: async (token, query) => (await load()).data.readAuditLog(token, query),
      updateVisitorVisibility: async (token, visibility) =>
        (await load()).data.updateVisitorVisibility(token, visibility),
      dispatchAdminAction: async (token, action) =>
        (await load()).data.dispatchAdminAction(token, action),
    },
  };
}
