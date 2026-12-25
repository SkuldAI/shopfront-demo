import { queryKeys } from '@/lib/queryKeys';
import type { Unsafe } from '@/infra/unsafe';

/**
 * Confirms that the line left the cart.
 *
 * @effect cache.invalidate - every cart query: totals and the discount are priced again
 * @effect toast.show - the item was removed
 */
export function showItemRemoved<T extends object>(data: T, unsafe: Pick<Unsafe, 'cache' | 'toast'>) {
  unsafe.cache.invalidate(queryKeys.cart.all);
  unsafe.toast.show('cart.removed', 'success');

  return data;
}
