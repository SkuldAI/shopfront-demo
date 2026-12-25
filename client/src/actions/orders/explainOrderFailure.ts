import { queryKeys } from '@/lib/queryKeys';
import type { Unsafe } from '@/infra/unsafe';
import type { FallbackFrom } from '@/types/flow';

const ORDER_ERROR_KEYS: Record<string, string> = {
  HTTP_404: 'orders.errors.notFound',
  HTTP_401: 'auth.signInFirst',
};

/**
 * Tells the customer why the order could not be archived or restored and ends the flow.
 *
 * @remarks After a timeout the client cannot know whether the server wrote, so the orders are read again.
 *
 * @reads data.fallbackFrom - the failed step and the code of its error
 * @writes data.failed - the error code
 * @effect cache.invalidate - every orders query: the server has the last word
 * @effect toast.show - an order that is not there, a missing session, or a generic failure
 * @effect monitor.captureError - only for a failure the customer did not cause
 */
export function explainOrderFailure<T extends { runId?: string } & FallbackFrom>(data: T, unsafe: Pick<Unsafe, 'cache' | 'toast' | 'monitor'>) {
  const code = data.fallbackFrom?.code;
  const key = code ? ORDER_ERROR_KEYS[code] : undefined;

  unsafe.cache.invalidate(queryKeys.orders.all);
  unsafe.toast.show(key ?? 'orders.errors.failed', 'error');
  if (!key) {
    unsafe.monitor.captureError(new Error(data.fallbackFrom?.message ?? 'order update failed'), {
      action: data.fallbackFrom?.action, code, runId: data.runId,
    });
  }

  return { ...data, failed: code ?? 'error', $$: { done: true } };
}
