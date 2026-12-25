import { discountErrorKey, isDiscountError } from '@/lib/discount';
import { queryKeys } from '@/lib/queryKeys';
import type { Unsafe } from '@/infra/unsafe';
import type { FallbackFrom } from '@/types/flow';

const CHECKOUT_ERROR_KEYS: Record<string, string> = {
  HTTP_409: 'checkout.errors.stockChanged',
  HTTP_400: 'checkout.errors.emptyCart',
  HTTP_401: 'auth.signInFirst',
};

/**
 * Tells the customer why the order was not placed and ends the flow.
 *
 * @remarks After a timeout the client cannot know whether the server created the order, so the
 * cart and the orders are read again.
 *
 * @reads data.fallbackFrom - the failed step and the code of its error
 * @writes data.failed - the error code
 * @effect cache.invalidate - every cart query and every orders query
 * @effect toast.show - a rejected discount code, changed stock, an empty cart, or a generic failure
 * @effect monitor.captureError - only for a failure the customer did not cause
 */
export function explainCheckoutFailure<T extends { runId?: string } & FallbackFrom>(data: T, unsafe: Pick<Unsafe, 'cache' | 'toast' | 'monitor'>) {
  const code = data.fallbackFrom?.code;
  const key = isDiscountError(code) ? discountErrorKey(code) : code ? CHECKOUT_ERROR_KEYS[code] : undefined;

  unsafe.cache.invalidate(queryKeys.cart.all);
  unsafe.cache.invalidate(queryKeys.orders.all);
  unsafe.toast.show(key ?? 'checkout.errors.failed', 'error');
  if (!key) {
    unsafe.monitor.captureError(new Error(data.fallbackFrom?.message ?? 'checkout failed'), {
      flow: 'checkout/place_order', code, runId: data.runId,
    });
  }

  return { ...data, failed: code ?? 'error', $$: { done: true } };
}
