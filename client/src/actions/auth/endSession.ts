import { resetApp, setAnonymous } from '@/lib/storeActions';
import type { Unsafe } from '@/infra/unsafe';

/**
 * Signs the customer out of this browser and purges what the session loaded.
 *
 * @remarks The server session is not revoked: the shop API has no sign-out route.
 *
 * @effect session.end - forgets the token; later requests are anonymous
 * @effect cache.clear - the cart and the orders of the customer leave the query cache
 * @effect store.dispatch - `resetApp`, then `setAnonymous`
 * @effect toast.show - confirms the sign-out
 */
export function endSession<T extends object>(data: T, unsafe: Pick<Unsafe, 'session' | 'cache' | 'store' | 'toast'>) {
  unsafe.session.end();
  unsafe.cache.clear();
  unsafe.store.dispatch(resetApp());
  unsafe.store.dispatch(setAnonymous());
  unsafe.toast.show('auth.signedOut', 'info');

  return data;
}
