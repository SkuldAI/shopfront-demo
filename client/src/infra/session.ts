/**
 * The shop session of this browser: what `auth/login` and `auth/signup` return, kept in
 * localStorage so a reload stays signed in. The ONE place the session token is read or written.
 *
 *   • `authFetch` reads the token for the `Authorization: Bearer` header of every API request
 *     (the api client and the UI flows' server port both go through it)
 *   • the `session` port (`sessionPort.ts`) writes it for the sign-in, sign-up and sign-out flows
 *   • `AuthProvider` reads it at boot and listens for a session the server no longer accepts
 */
import { STORAGE_KEYS } from '@/lib/storageKeys';
import type { Session } from '@/types/shop';
import { readStorage, removeStorage, writeStorage } from './appStorage';

function isSession(value: unknown): value is Session {
  const session = value as Partial<Session> | null;
  return !!session && typeof session.token === 'string' && session.token.length > 0
    && typeof session.expiresAt === 'string'
    && !!session.customer && typeof session.customer._id === 'string' && typeof session.customer.email === 'string';
}

/** The stored session, or null when there is none, it is unreadable or it has expired. */
export function readSession(now: number = Date.now()): Session | null {
  const raw = readStorage(STORAGE_KEYS.shopSession);
  if (!raw) return null;

  try {
    const session: unknown = JSON.parse(raw);
    if (!isSession(session)) return null;
    const expires = Date.parse(session.expiresAt);
    return Number.isNaN(expires) || expires > now ? session : null;
  } catch {
    return null;
  }
}

export function writeSession(session: Session): void {
  writeStorage(STORAGE_KEYS.shopSession, JSON.stringify(session));
}

export function clearSession(): void {
  removeStorage(STORAGE_KEYS.shopSession);
}

/** The bearer token for an API request, or null when nobody is signed in. */
export function sessionToken(): string | null {
  return readSession()?.token ?? null;
}

const rejectionListeners = new Set<() => void>();

/** Called when the server answers 401 to the stored token. Returns the unsubscribe. */
export function onSessionRejected(listener: () => void): () => void {
  rejectionListeners.add(listener);
  return () => { rejectionListeners.delete(listener); };
}

/**
 * The server refused `token` (expired or revoked). The session is dropped, unless a newer one
 * replaced it while the request was in flight, and the listeners are told.
 */
export function rejectSession(token: string): void {
  if (sessionToken() !== token) return;
  clearSession();
  for (const listener of [...rejectionListeners]) listener();
}
