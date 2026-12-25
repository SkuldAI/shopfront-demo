import { queryKeys } from '@/lib/queryKeys';
import { discountCleared } from '@/lib/storeActions';
import type { Unsafe } from '@/infra/unsafe';

/**
 * Takes the discount code off the cart.
 *
 * @remarks Nothing was redeemed by applying it, so there is nothing to undo on the server.
 *
 * @effect store.dispatch - `discountCleared`: cart and checkout read the cart without a code
 * @effect cache.invalidate - every cart query
 * @effect toast.show - the code was removed
 */
export function clearDiscount<T extends object>(data: T, unsafe: Pick<Unsafe, 'store' | 'cache' | 'toast'>) {
  unsafe.store.dispatch(discountCleared());
  unsafe.cache.invalidate(queryKeys.cart.all);
  unsafe.toast.show('discount.removed', 'info');

  return data;
}
