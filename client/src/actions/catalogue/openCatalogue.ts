import type { Unsafe } from '@/infra/unsafe';

/**
 * Opens the catalogue.
 *
 * @effect nav.go - `/`
 */
export function openCatalogue<T extends object>(data: T, unsafe: Pick<Unsafe, 'nav'>) {
  unsafe.nav.go('/');
  return data;
}
