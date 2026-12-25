import { queryKeys } from '@/lib/queryKeys';
import { discountCleared } from '@/lib/storeActions';
import type { Unsafe } from '@/infra/unsafe';

/**
 * Confirms the placed order: the cart is empty and the discount code is used.
 *
 * @effect store.dispatch - `discountCleared`: the code belongs to the order, not to the next cart
 * @effect cache.invalidate - every cart query and every orders query
 * @effect toast.show - the order was placed
 */
export function showOrderPlaced<T extends object>(data: T, unsafe: Pick<Unsafe, 'store' | 'cache' | 'toast'>) {
  unsafe.store.dispatch(discountCleared());
  unsafe.cache.invalidate(queryKeys.cart.all);
  unsafe.cache.invalidate(queryKeys.orders.all);
  unsafe.toast.show('checkout.placed', 'success');

  return data;
}
