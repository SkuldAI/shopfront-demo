import { queryKeys } from '@/lib/queryKeys';
import type { Unsafe } from '@/infra/unsafe';

/**
 * Confirms that the product is in the cart.
 *
 * @effect cache.invalidate - every cart query: the cart is read from the server again
 * @effect toast.show - the product was added
 */
export function showItemAdded<T extends object>(data: T, unsafe: Pick<Unsafe, 'cache' | 'toast'>) {
  unsafe.cache.invalidate(queryKeys.cart.all);
  unsafe.toast.show('cart.added', 'success');

  return data;
}
