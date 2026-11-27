import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthSecrets } from './auth-types.ts';
import {
  corsHeaders,
  extractBearerToken,
  extractClientIp,
  hashClientIdentifier,
  jsonResponse,
  parseAllowedOrigins,
  readJsonBody,
} from './http.ts';
import { failure } from './service-result.ts';
import { MIN_SESSION_SECRET_BYTES } from './token.ts';

export interface EdgeContext {
  request: Request;
  body: unknown;
  token: string | undefined;
  clientIdHash: string;
  secrets: AuthSecrets;
  supabase: SupabaseClient;
}

export type EnvGetter = (key: string) => string | undefined;

const textEncoder = new TextEncoder();

export interface EdgePostOptions {
  maxBodyBytes?: number | undefined;
}

export async function handleEdgePost(
  request: Request,
  getEnv: EnvGetter,
  handler: (context: EdgeContext) => Promise<Response | { status: number; body: unknown }>,
  options?: EdgePostOptions,
): Promise<Response> {
  const allowedOrigins = parseAllowedOrigins(getEnv('ARATA_ALLOWED_ORIGINS'));
  const headers = corsHeaders(request.headers.get('origin'), allowedOrigins);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== 'POST') {
    return jsonResponse(failure(400, 'invalid_request', 'Method not allowed').error, 405, headers);
  }

  const sessionSecret = getEnv('ARATA_SESSION_SECRET');
  const supabaseUrl = getEnv('SUPABASE_URL');
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');

  if (
    !sessionSecret ||
    textEncoder.encode(sessionSecret).byteLength < MIN_SESSION_SECRET_BYTES ||
    !supabaseUrl ||
    !serviceRoleKey
  ) {
    return jsonResponse(
      failure(500, 'server_error', 'Server authentication configuration is incomplete').error,
      500,
      headers,
    );
  }

  const parsedBody = await readJsonBody(request, options?.maxBodyBytes);
  if (!parsedBody.ok) {
    return jsonResponse(parsedBody.error, parsedBody.status, headers);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const ip = extractClientIp(request.headers);
  const clientIdHash = await hashClientIdentifier(ip, sessionSecret);

  try {
    const result = await handler({
      request,
      body: parsedBody.data,
      token: extractBearerToken(request.headers),
      clientIdHash,
      secrets: {
        seedAdminPassword: getEnv('ARATA_SEED_ADMIN_PASSWORD'),
        masterKey: getEnv('ARATA_MASTER_KEY'),
        sessionSecret,
      },
      supabase,
    });
    if (result instanceof Response) return result;
    return jsonResponse(result.body, result.status, headers);
  } catch {
    return jsonResponse(
      failure(500, 'server_error', 'An unexpected server error occurred').error,
      500,
      headers,
    );
  }
}
