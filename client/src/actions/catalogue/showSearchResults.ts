import { queryKeys } from '@/lib/queryKeys';
import { catalogueSearched } from '@/lib/storeActions';
import type { Unsafe } from '@/infra/unsafe';
import type { ProductPage } from '@/types/shop';

/**
 * Shows the search results in the catalogue.
 *
 * @reads data.query - the search text the results belong to
 * @reads data.products - the products the server found
 * @effect cache.set - the results enter the query cache under the key of that search
 * @effect store.dispatch - `catalogueSearched`: the catalogue reads the query of that search
 */
export function showSearchResults<T extends { query: string; products: ProductPage }>(data: T, unsafe: Pick<Unsafe, 'cache' | 'store'>) {
  unsafe.cache.set<ProductPage>(queryKeys.products.list(data.query), data.products);
  unsafe.store.dispatch(catalogueSearched(data.query));

  return data;
}
