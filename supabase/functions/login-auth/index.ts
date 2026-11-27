import { createAuthService } from '../_shared/auth-service.ts';
import { handleEdgePost } from '../_shared/edge-runtime.ts';
import { createSupabaseAuthStore } from '../_shared/supabase-stores.ts';

Deno.serve((request) =>
  handleEdgePost(
    request,
    (key) => Deno.env.get(key),
    async ({ body, clientIdHash, secrets, supabase }) => {
      const authService = createAuthService({
        store: createSupabaseAuthStore(supabase),
        secrets,
      });
      const result = await authService.login(body, clientIdHash);
      return result.ok
        ? { status: 200, body: result.data }
        : { status: result.status, body: result.error };
    },
  ),
);
