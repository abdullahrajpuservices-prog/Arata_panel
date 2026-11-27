import { failure, type ServiceFailure } from './service-result.ts';

export const MAX_JSON_BODY_BYTES = 16 * 1024;

const textEncoder = new TextEncoder();

export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

const SUBDOMAIN_PREFIX_PATTERN = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;

export function isOriginAllowed(origin: string, allowedOrigins: readonly string[]): boolean {
  if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return true;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  for (const pattern of allowedOrigins) {
    if (!pattern.includes('*')) continue;
    const wildcardMatch = /^(https?:)\/\/\*\.([^/]+)$/i.exec(pattern);
    if (!wildcardMatch || !wildcardMatch[1] || !wildcardMatch[2]) continue;

    const expectedProto = wildcardMatch[1].toLowerCase();
    const baseHost = wildcardMatch[2].toLowerCase();
    if (parsedOrigin.protocol.toLowerCase() !== expectedProto) continue;
    if (parsedOrigin.port !== '') continue;

    const host = parsedOrigin.hostname.toLowerCase();
    if (!host.endsWith(`.${baseHost}`)) continue;
    const prefix = host.slice(0, host.length - baseHost.length - 1);
    if (SUBDOMAIN_PREFIX_PATTERN.test(prefix)) return true;
  }

  return false;
}

export function corsHeaders(origin: string | null, allowedOrigins: readonly string[]): Headers {
  const headers = new Headers({
    Vary: 'Origin',
    'Cache-Control': 'no-store',
  });
  if (origin && isOriginAllowed(origin, allowedOrigins)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, apikey, x-client-info',
    );
    headers.set('Access-Control-Max-Age', '86400');
  }
  return headers;
}

export function jsonResponse(body: unknown, status: number, baseHeaders: Headers): Response {
  const headers = new Headers(baseHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(body), { status, headers });
}

export async function readJsonBody(
  request: Request,
  maxBytes: number = MAX_JSON_BODY_BYTES,
): Promise<{ ok: true; data: unknown } | ServiceFailure> {
  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null && Number(declaredLength) > maxBytes) {
    return failure(400, 'invalid_request', 'Request payload is too large');
  }
  const text = await request.text();
  if (textEncoder.encode(text).byteLength > maxBytes) {
    return failure(400, 'invalid_request', 'Request payload is too large');
  }
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return failure(400, 'invalid_request', 'Request body must be valid JSON');
  }
}

export function extractBearerToken(headers: Headers): string | undefined {
  const header = headers.get('authorization');
  if (!header) return undefined;
  const [scheme, token] = header.split(' ', 2);
  if (scheme?.toLowerCase() !== 'bearer' || !token) return undefined;
  return token.trim() || undefined;
}

export function extractClientIp(headers: Headers): string {
  const cfIp = headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return 'unknown';
}

export async function hashClientIdentifier(ip: string, secret: string): Promise<string> {
  const bytes = textEncoder.encode(`${ip}:${secret}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
