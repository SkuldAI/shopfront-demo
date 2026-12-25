import type { Unsafe } from '@/infra/unsafe';

/**
 * Opens the checkout.
 *
 * @effect nav.go - `/checkout`
 */
export function openCheckout<T extends object>(data: T, unsafe: Pick<Unsafe, 'nav'>) {
  unsafe.nav.go('/checkout');
  return data;
}
