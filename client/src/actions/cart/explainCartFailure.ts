import { queryKeys } from '@/lib/queryKeys';
import type { Unsafe } from '@/infra/unsafe';
import type { FallbackFrom } from '@/types/flow';

const CART_ERROR_KEYS: Record<string, string> = {
  HTTP_409: 'cart.errors.outOfStock',
  HTTP_400: 'cart.errors.limit',
  HTTP_404: 'cart.errors.notFound',
  HTTP_401: 'auth.signInFirst',
};

/**
 * Tells the customer why the cart could not be changed and ends the flow.
 *
 * @remarks After a timeout the client cannot know whether the server wrote, so the cart is read again.
 *
 * @reads data.fallbackFrom - the failed step and the code of its error
 * @writes data.failed - the error code
 * @effect cache.invalidate - every cart query: the server has the last word
 * @effect toast.show - short stock, the limit per line, a missing line, or a generic failure
 * @effect monitor.captureError - only for a failure the customer did not cause
 */
export function explainCartFailure<T extends { runId?: string } & FallbackFrom>(data: T, unsafe: Pick<Unsafe, 'cache' | 'toast' | 'monitor'>) {
  const code = data.fallbackFrom?.code;
  const key = code ? CART_ERROR_KEYS[code] : undefined;

  unsafe.cache.invalidate(queryKeys.cart.all);
  unsafe.toast.show(key ?? 'cart.errors.failed', 'error');
  if (!key) {
    unsafe.monitor.captureError(new Error(data.fallbackFrom?.message ?? 'cart update failed'), {
      action: data.fallbackFrom?.action, code, runId: data.runId,
    });
  }

  return { ...data, failed: code ?? 'error', $$: { done: true } };
}
