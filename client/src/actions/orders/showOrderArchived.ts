import { queryKeys } from '@/lib/queryKeys';
import type { Unsafe } from '@/infra/unsafe';

/**
 * Confirms that the order was archived.
 *
 * @effect cache.invalidate - every orders query: both lists and the order itself are read again
 * @effect toast.show - the order was archived
 */
export function showOrderArchived<T extends object>(data: T, unsafe: Pick<Unsafe, 'cache' | 'toast'>) {
  unsafe.cache.invalidate(queryKeys.orders.all);
  unsafe.toast.show('orders.archived', 'success');

  return data;
}
