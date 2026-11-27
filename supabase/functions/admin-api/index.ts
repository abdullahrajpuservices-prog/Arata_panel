import { createAdminApi } from '../_shared/admin-api-core.ts';
import { handleEdgePost } from '../_shared/edge-runtime.ts';
import { createSupabaseAdminStore } from '../_shared/supabase-stores.ts';

const ADMIN_API_MAX_BODY_BYTES = 2 * 1024 * 1024;

Deno.serve((request) =>
  handleEdgePost(
    request,
    (key) => Deno.env.get(key),
    async ({ body, token, secrets, supabase }) => {
      const adminApi = createAdminApi({
        secrets,
        store: createSupabaseAdminStore(supabase),
      });
      const result = await adminApi.handle(token, body);
      return result.ok
        ? { status: 200, body: result.data }
        : { status: result.status, body: result.error };
    },
    { maxBodyBytes: ADMIN_API_MAX_BODY_BYTES },
  ),
);
