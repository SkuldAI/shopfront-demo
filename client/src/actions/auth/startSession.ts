import { setAuthenticated } from '@/lib/storeActions';
import type { Unsafe } from '@/infra/unsafe';
import type { Session } from '@/types/shop';

/**
 * Keeps the session the server returned and marks the customer as signed in.
 *
 * @reads data.session - the session of `auth/login` or `auth/signup`
 * @writes data.session - reduced to the customer: the token does not travel further on the data
 * @effect session.start - stores the token; every later API request carries it
 * @effect store.dispatch - `setAuthenticated`: the shell shows the customer
 * @effect toast.show - welcomes the customer
 */
export function startSession<T extends { session: Session }>(data: T, unsafe: Pick<Unsafe, 'session' | 'store' | 'toast'>) {
  const { customer } = data.session;

  unsafe.session.start(data.session);
  unsafe.store.dispatch(setAuthenticated(customer));
  unsafe.toast.show('auth.welcome', 'success', { name: customer.name ?? customer.email });

  return { ...data, session: { customer } };
}
