import type { Unsafe } from '@/infra/unsafe';

/**
 * Lets a signed-in customer through; sends a visitor to the sign-in screen and ends the flow.
 *
 * @writes data.signInRequired - `true` when the flow ended because nobody is signed in
 * @effect store.select - the auth status of the `account` slice
 * @effect toast.show - asks the visitor to sign in first
 * @effect nav.go - `/login`, for a visitor only
 */
export function requireCustomer<T extends object>(data: T, unsafe: Pick<Unsafe, 'store' | 'toast' | 'nav'>) {
  if (unsafe.store.select((state) => state.account.status) === 'authenticated') return data;

  unsafe.toast.show('auth.signInFirst', 'info');
  unsafe.nav.go('/login');

  return { ...data, signInRequired: true, $$: { done: true } };
}
