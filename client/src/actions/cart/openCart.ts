import type { Unsafe } from '@/infra/unsafe';

/**
 * Opens the cart.
 *
 * @effect nav.go - `/cart`
 */
export function openCart<T extends object>(data: T, unsafe: Pick<Unsafe, 'nav'>) {
  unsafe.nav.go('/cart');
  return data;
}
