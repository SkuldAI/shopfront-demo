import type { Unsafe } from '@/infra/unsafe';
import type { FallbackFrom } from '@/types/flow';

/**
 * Tells the visitor the search failed and ends the flow; the catalogue keeps what it showed.
 *
 * @reads data.fallbackFrom - the failed step and the code of its error
 * @writes data.failed - the error code
 * @effect toast.show - the search could not be run
 * @effect monitor.captureError - reports the failure
 */
export function explainSearchFailure<T extends { runId?: string } & FallbackFrom>(data: T, unsafe: Pick<Unsafe, 'toast' | 'monitor'>) {
  unsafe.toast.show('catalogue.searchFailed', 'error');
  unsafe.monitor.captureError(new Error(data.fallbackFrom?.message ?? 'product search failed'), {
    flow: 'catalogue/search', code: data.fallbackFrom?.code, runId: data.runId,
  });

  return { ...data, failed: data.fallbackFrom?.code ?? 'error', $$: { done: true } };
}
