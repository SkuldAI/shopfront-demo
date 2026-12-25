/**
 * Every localStorage key the app uses, in one place (constants only: reading and writing is
 * `infra/appStorage.ts`).
 *
 * Centralising them keeps sign-out honest: a key invented inline somewhere is a key that
 * survives it.
 */
export const STORAGE_KEYS = {
  appLanguage: 'appLanguage',
  /** The shop session (`{ token, expiresAt, customer }` as JSON), see `infra/session.ts`. */
  shopSession: 'shopSession',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
