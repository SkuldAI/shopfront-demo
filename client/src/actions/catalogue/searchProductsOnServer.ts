import { signalOf } from '@/lib/flowErrors';
import type { Unsafe } from '@/infra/unsafe';
import type { Ctx, TriggerData } from '@/types/flow';

/**
 * Loads the products that match the search text.
 *
 * @reads data.detail.q - the search text; empty for the whole catalogue
 * @writes data.query - the trimmed search text
 * @writes data.products - the first page of matching products
 * @effect server.call - server flow `products/list_products`
 */
export async function searchProductsOnServer<T extends TriggerData<{ q: string }>>(
  data: T,
  unsafe: Pick<Unsafe, 'server'>,
  ctx?: Ctx,
) {
  const query = data.detail.q.trim();
  const products = await unsafe.server.call('products/list_products', {
    input: query ? { q: query } : {},
    signal: signalOf(ctx),
    runId: data.runId,
  });
  return { ...data, query, products };
}
