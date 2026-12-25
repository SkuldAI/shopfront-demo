import { queryKeys } from '@/lib/queryKeys';
import type { Unsafe } from '@/infra/unsafe';

/**
 * Confirms that the order is back in the list.
 *
 * @effect cache.invalidate - every orders query: both lists and the order itself are read again
 * @effect toast.show - the order was restored
 */
export function showOrderRestored<T extends object>(data: T, unsafe: Pick<Unsafe, 'cache' | 'toast'>) {
  unsafe.cache.invalidate(queryKeys.orders.all);
  unsafe.toast.show('orders.restored', 'success');

  return data;
}
