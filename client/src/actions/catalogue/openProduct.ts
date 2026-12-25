import type { Unsafe } from '@/infra/unsafe';
import type { TriggerData } from '@/types/flow';

/**
 * Opens the page of the chosen product.
 *
 * @reads data.detail.productId - the product the visitor chose in the catalogue
 * @effect nav.go - `/products/<productId>`
 */
export function openProduct<T extends TriggerData<{ productId: string }>>(data: T, unsafe: Pick<Unsafe, 'nav'>) {
  unsafe.nav.go(`/products/${encodeURIComponent(data.detail.productId)}`);
  return data;
}
