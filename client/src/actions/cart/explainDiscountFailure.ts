import { discountErrorKey, isDiscountError } from '@/lib/discount';
import type { Unsafe } from '@/infra/unsafe';
import type { FallbackFrom } from '@/types/flow';

/**
 * Tells the customer why the discount code was not applied and ends the flow.
 *
 * @remarks The code applied before, if any, stays applied.
 *
 * @reads data.fallbackFrom - the failed step and the `discount_*` code of its error
 * @writes data.failed - the error code
 * @effect toast.show - unknown, not yet valid, expired, used up, below the minimum, or a generic failure
 * @effect monitor.captureError - only when the failure is not a rejected code
 */
export function explainDiscountFailure<T extends { runId?: string } & FallbackFrom>(data: T, unsafe: Pick<Unsafe, 'toast' | 'monitor'>) {
  const code = data.fallbackFrom?.code;

  unsafe.toast.show(discountErrorKey(code), 'error');
  if (!isDiscountError(code)) {
    unsafe.monitor.captureError(new Error(data.fallbackFrom?.message ?? 'discount preview failed'), {
      action: data.fallbackFrom?.action, code, runId: data.runId,
    });
  }

  return { ...data, failed: code ?? 'error', $$: { done: true } };
}
