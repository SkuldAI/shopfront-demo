/**
 * localStorage access for app-level settings (the language) and the shop session. The keys are
 * the pure constants of `lib/storageKeys.ts`.
 */
import type { StorageKey } from '@/lib/storageKeys';

/** localStorage throws in private-mode Safari and inside some webviews — never let it break a render. */
export function readStorage(key: StorageKey): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: StorageKey, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable — non-fatal */
  }
}

export function removeStorage(key: StorageKey): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage unavailable — non-fatal */
  }
}
