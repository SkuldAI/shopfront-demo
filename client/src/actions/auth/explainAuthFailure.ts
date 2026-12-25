import type { Unsafe } from '@/infra/unsafe';
import type { FallbackFrom } from '@/types/flow';

const AUTH_ERROR_KEYS: Record<string, string> = {
  HTTP_401: 'auth.errors.invalidCredentials',
  HTTP_409: 'auth.errors.emailTaken',
  HTTP_400: 'auth.errors.invalidInput',
};

/**
 * Tells the visitor why signing in or signing up failed and ends the flow.
 *
 * @reads data.fallbackFrom - the failed step and the code of its error
 * @writes data.failed - the error code
 * @effect toast.show - wrong credentials, email taken, rejected input, or a generic failure
 * @effect monitor.captureError - only for a failure the visitor did not cause
 */
export function explainAuthFailure<T extends { runId?: string } & FallbackFrom>(data: T, unsafe: Pick<Unsafe, 'toast' | 'monitor'>) {
  const code = data.fallbackFrom?.code;
  const key = code ? AUTH_ERROR_KEYS[code] : undefined;

  unsafe.toast.show(key ?? 'auth.errors.failed', 'error');
  if (!key) {
    unsafe.monitor.captureError(new Error(data.fallbackFrom?.message ?? 'authentication failed'), {
      action: data.fallbackFrom?.action, code, runId: data.runId,
    });
  }

  return { ...data, failed: code ?? 'error', $$: { done: true } };
}
