import { queryKeys } from '@/lib/queryKeys';
import { discountApplied } from '@/lib/storeActions';
import type { Unsafe } from '@/infra/unsafe';
import type { Cart } from '@/types/shop';

/**
 * Shows the cart with the accepted discount code.
 *
 * @reads data.discountCode - the code the server accepted
 * @reads data.cart - the cart priced with it
 * @effect cache.set - the priced cart enters the query cache under the key of that code
 * @effect store.dispatch - `discountApplied`: cart and checkout read the cart with the code
 * @effect toast.show - the code was applied
 */
export function showDiscountApplied<T extends { discountCode: string; cart: Cart }>(data: T, unsafe: Pick<Unsafe, 'cache' | 'store' | 'toast'>) {
  unsafe.cache.set<Cart>(queryKeys.cart.current(data.discountCode), data.cart);
  unsafe.store.dispatch(discountApplied(data.discountCode));
  unsafe.toast.show('discount.applied', 'success', { code: data.discountCode });

  return data;
}
