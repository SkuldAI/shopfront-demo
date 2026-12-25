/**
 * Authenticated `fetch` against the API: the ONE place a request to the server is built.
 * Shared by `infra/apiClient` (TanStack Query reads) and by the server port
 * (`unsafe.server`, UI flows), so the auth rules exist once:
 *
 *   • attach the shop session token (`Authorization: Bearer <session token>`) when there is one
 *   • a 401 to that token means the session is over: it is dropped (`rejectSession`) and the
 *     auth provider signs the customer out
 *
 * Public routes (the catalogue, sign-in, sign-up) work without a token.
 */
import { STORAGE_KEYS } from '@/lib/storageKeys';
import { readStorage } from './appStorage';
import { getApiBaseUrl } from './env';
import { rejectSession, sessionToken } from './session';

export interface AuthFetchInit {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

function currentLocale(): string {
  return (readStorage(STORAGE_KEYS.appLanguage) ?? 'en').split('-')[0].toLowerCase();
}

function buildHeaders(init: AuthFetchInit, token: string | null): HeadersInit {
  const headers: Record<string, string> = { Accept: 'application/json', Locale: currentLocale(), ...init.headers };

  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  return headers;
}

function buildUrl(path: string, query?: AuthFetchInit['query']): string {
  const url = new URL(`${getApiBaseUrl()}/${path.replace(/^\//, '')}`, window.location.origin);

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  return url.toString();
}

/** Sends the request with the session token. `path` is relative to the API base (`orders/123`). */
export async function authFetch(path: string, init: AuthFetchInit = {}): Promise<Response> {
  const token = sessionToken();
  const response = await fetch(buildUrl(path, init.query), {
    method: init.method ?? 'GET',
    headers: buildHeaders(init, token),
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
  });

  if (response.status === 401 && token) rejectSession(token);

  return response;
}

/** The parsed JSON body, the raw text when it is not JSON, null when empty. */
export async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
