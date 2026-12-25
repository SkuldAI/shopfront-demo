/**
 * Shop customer authentication helpers (pure). The shop does not use Firebase: a customer signs
 * in with email + password and gets an opaque session token (see actions/auth/issueSession).
 */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_EMAIL_LENGTH = 254;

/** The one answer for a failed login: it never says whether the email exists. */
export const INVALID_CREDENTIALS = 'invalid email or password';

export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

/** The token of an `Authorization: Bearer <token>` header, or undefined. */
export function bearerToken(header: unknown): string | undefined {
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) return undefined;
    return header.slice('Bearer '.length).trim() || undefined;
}
