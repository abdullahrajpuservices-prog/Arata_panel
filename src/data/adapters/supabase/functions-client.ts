import type { z } from 'zod';
import { apiErrorSchema } from '@shared/contracts.ts';
import type { PortFailure, PortResult } from '../../ports/index.ts';

export interface FunctionsClientConfig {
  baseUrl: string;
  apikey?: string | undefined;
}

export interface FunctionCall<T> {
  name: 'login-auth' | 'change-password' | 'admin-api';
  body: unknown;
  responseSchema: z.ZodType<T>;
  token?: string;
}

const NETWORK_FAILURE: PortFailure = {
  code: 'network_error',
  message: 'Cannot reach the server. Check your connection and try again.',
};

const UNEXPECTED_RESPONSE: PortFailure = {
  code: 'server_error',
  message: 'The server sent an unexpected response.',
};

function buildHeaders(token: string | undefined, apikey: string | undefined): Headers {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (apikey) headers.set('apikey', apikey);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return headers;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function failureFromBody(body: unknown): PortFailure {
  const parsed = apiErrorSchema.safeParse(body);
  if (!parsed.success) return UNEXPECTED_RESPONSE;
  const { code, message, retryAfterSeconds } = parsed.data.error;
  return retryAfterSeconds === undefined ? { code, message } : { code, message, retryAfterSeconds };
}

export function createFunctionsClient({ baseUrl, apikey }: FunctionsClientConfig) {
  const root = baseUrl.replace(/\/+$/, '');

  async function call<T>({
    name,
    body,
    responseSchema,
    token,
  }: FunctionCall<T>): Promise<PortResult<T>> {
    let response: Response;
    try {
      response = await fetch(`${root}/functions/v1/${name}`, {
        method: 'POST',
        headers: buildHeaders(token, apikey),
        body: JSON.stringify(body),
        credentials: 'omit',
        cache: 'no-store',
      });
    } catch {
      return { ok: false, error: NETWORK_FAILURE };
    }

    const json = await readJson(response);
    if (!response.ok) return { ok: false, error: failureFromBody(json) };

    const parsed = responseSchema.safeParse(json);
    return parsed.success
      ? { ok: true, value: parsed.data }
      : { ok: false, error: UNEXPECTED_RESPONSE };
  }

  return { call };
}

export type FunctionsClient = ReturnType<typeof createFunctionsClient>;
